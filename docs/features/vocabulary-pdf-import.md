# Vocabulary PDF Import

## Overview

Teacher có thể import learning item ngay trong Lesson Editor bằng PDF có text layer. Learning item gồm `WORD`, `PHRASE`, `SENTENCE`, `GRAMMAR`; tất cả được lưu trong ngân hàng `Vocabulary`, gắn vào lesson và dùng chung cho flashcard/quiz.

## Flow

1. `POST /api/admin/lessons/:lessonId/vocabularies/import/preview`
   - multipart field `file`
   - chỉ nhận `application/pdf`, đuôi `.pdf`, tối đa 20 MB và magic bytes `%PDF-`
   - validate và lưu PDF vào thư mục private `data/vocabulary-import-jobs/`
   - tạo `VocabularyImportJob` rồi trả `202 Accepted` ngay; request không chờ PDF parser hoặc DeepSeek
   - response gồm `jobId`, `eventsUrl`, `statusUrl`, `resultUrl`
2. Client mở `EventSource` tới `GET /api/admin/vocabulary-import/jobs/:jobId/events`.
   - nhận các event `progress`, `completed`, `failed`
   - SSE chỉ chứa trạng thái nhỏ, không truyền PDF, ảnh hoặc preview base64
   - nếu proxy/CDN làm hỏng kết nối SSE, client tự chuyển sang polling `statusUrl` mỗi giây
3. PM2 process `funchinese-vocabulary-worker` claim job bằng PostgreSQL `FOR UPDATE SKIP LOCKED`.
   - extract text + embedded images, không OCR
   - gửi candidate cùng raw text từng trang có đánh số dòng sang DeepSeek để phân đoạn, ghép/tách dòng, phân loại và chuẩn hóa; tuyệt đối không gửi image/data URL
   - DeepSeek được phép ghép câu/ngữ pháp bị xuống dòng hoặc tách nhiều item nằm chung một block, đồng thời trả `sourceIds`, `sourcePage`, `sourceLines` để truy vết
   - tắt DeepSeek thinking mode, timeout từng batch 150 giây
   - ghép kết quả chữ đã tinh chỉnh với ảnh gốc theo `id`
   - ghi preview tạm vào file private và đánh dấu job `COMPLETED`
4. Sau event `completed`, client gọi `GET /api/admin/vocabulary-import/jobs/:jobId/result` và hiển thị preview.
5. Teacher sửa/bỏ dòng hoặc chọn/bỏ ảnh trong preview.
6. `POST /api/admin/lessons/:lessonId/vocabularies/import/confirm`
   - lưu ảnh được chọn vào private AWS S3 theo dạng `images/words/<chữ-Trung>.png` và chỉ ghi object key vào `Vocabulary.imageUrls`
   - tạo learning item mới hoặc dùng lại item cùng nội dung + HSK level + `contentType`
   - attach vào lesson trong Prisma transaction
   - duplicate trong cùng lesson/payload được skip, không overwrite

## Job States

| Status | Stage | Ý nghĩa |
| --- | --- | --- |
| `QUEUED` | `queued` | Job đã lưu, đang chờ worker |
| `PROCESSING` | `parsing_pdf` | Đang đọc text và embedded images |
| `PROCESSING` | `refining_vocabulary` | DeepSeek đang tinh chỉnh theo batch |
| `PROCESSING` | `preparing_preview` | Đang ghi preview private |
| `COMPLETED` | `completed` | Có thể tải `resultUrl` |
| `FAILED` | `failed` | `error` chứa lý do an toàn cho teacher |

Trạng thái nằm trong PostgreSQL nên không mất khi browser reload, SSE reconnect hoặc Next.js restart. PDF/result tạm không nằm trong database để tránh JSONB/base64 lớn. Worker cleanup job và file hết hạn sau 24 giờ.

## Auth And Privacy

- Mọi endpoint tạo job, status, SSE và result đều yêu cầu teacher session.
- Query luôn giới hạn theo cả `jobId` và `teacherId`; teacher không subscribe hoặc tải kết quả của người khác.
- `jobId` là UUID ngẫu nhiên.
- PDF/result nằm ngoài `public/`; chỉ result route đã auth mới đọc được.
- Payload DeepSeek được dựng whitelist và không serialize `images`/`dataUrl`.

## Operations

Database migration: `20260813143000_add_vocabulary_import_jobs`. Trên môi trường có migration history đồng bộ, áp dụng bằng `npx prisma migrate deploy` trước khi start worker.

Worker chạy riêng với PM2:

```bash
npm run vocabulary-import:worker
```

Production process name: `funchinese-vocabulary-worker`. Worker hỗ trợ graceful `SIGINT`/`SIGTERM` và có thể chạy nhiều instance vì claim job dùng row locking.

Nginx SSE route phải tắt buffering:

```nginx
location ~ ^/api/admin/vocabulary-import/jobs/[^/]+/events$ {
    proxy_pass http://localhost:3003;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
}
```

Useful logs:

```bash
pm2 logs funchinese-vocabulary-worker --lines 100
```

Worker ghi structured JSON cho các event `vocabulary_import_started`, `vocabulary_import_completed`, `vocabulary_import_failed`, `vocabulary_import_cleanup` kèm `jobId`.

## Parser Rules

- Chinese: có Unicode `U+3400–U+4DBF` hoặc `U+4E00–U+9FFF`.
- Pinyin: mọi token phải là syllable Pinyin hợp lệ; hỗ trợ câu dài tới 80 âm tiết ở parser local trước khi AI chuẩn hóa.
- Meaning: text còn lại sau khi bỏ label trang/template.
- Một page có thể trả nhiều từ, cụm, câu và cấu trúc ngữ pháp. AI phải giữ nguyên câu hoàn chỉnh dù text layer xuống dòng.
- Heuristic local chỉ tạo candidate ban đầu; DeepSeek là bước quyết định ranh giới và `contentType`, có raw page context để sửa việc ghép sai.
- Preview cho phép teacher sửa nội dung, pinyin, nghĩa và loại learning item trước khi xác nhận.
- Embedded images được hash; ảnh xuất hiện trên ít nhất 50% số page được xem là template/decorative và bị bỏ.
- `pdf-parse` không cung cấp tọa độ text/image đáng tin cậy. Version này trả `x/y = null` và gán ảnh page-specific cho vocabulary chính của page để teacher review.
- Worker yêu cầu `DEEPSEEK_API_KEY`. Có thể chọn model qua `DEEPSEEK_VOCABULARY_MODEL` (mặc định `deepseek-v4-flash`). Nếu DeepSeek lỗi, job chuyển `FAILED` và không hiển thị dữ liệu chưa tinh chỉnh như thể đã hoàn tất.

## Current Limitations

- Không OCR page scan/image-only.
- Chỉ hỗ trợ PDF; contract parser/import tách riêng để bổ sung PPT/PPTX sau.
- Queue hiện dùng PostgreSQL polling mỗi giây, phù hợp lưu lượng admin hiện tại; chưa có priority/retry tự động.
- Giới hạn 20 MB/100 vocabulary vẫn áp dụng.
- Vocabulary phụ không có meaning được lưu chuỗi rỗng vì schema Vocabulary hiện yêu cầu `meaningVi`.
