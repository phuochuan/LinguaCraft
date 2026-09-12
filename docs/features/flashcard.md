# Flashcard & Spaced Repetition (SM-2)

## Overview

Hệ thống flashcard dùng thuật toán **SM-2** (SuperMemo 2) để lập lịch ôn từ vựng tối ưu theo khoảng cách thời gian.

Trong phiên flashcard, learning item loại `WORD` có nút **Luyện viết Hán tự**. Học sinh luyện lần lượt từng ký tự bằng touch, stylus hoặc chuột; hệ thống kiểm tra thứ tự, hướng và vị trí nét, đồng thời cung cấp animation và gợi ý khi viết sai nhiều lần.

## Data Models

### Vocabulary
Từ vựng gốc HSK:
```
hanzi, pinyin, hanViet, meaningVi, exampleSentence, audioUrl, imageUrls, hskLevel, contentType, wordType
```

`contentType` gồm `WORD`, `PHRASE`, `SENTENCE`, `GRAMMAR`. Tất cả loại đều dùng chung SM-2; câu/ngữ pháp được xuống dòng và hiển thị cỡ chữ phù hợp trên card.

### UserVocabulary
Bản ghi spaced repetition cho mỗi user ↔ từ:
```
userId, vocabularyId, timesCorrect, timesWrong,
easeFactor (Float, default 2.5),   ← độ khó mới nhớ
interval (Int, default 1),          ← số ngày đến lần ôn tiếp
nextReviewAt (DateTime),             ← khi nào cần ôn
lastSeenAt (DateTime)
```

Quy ước hiện tại:
- Record có `timesCorrect = 0` và `timesWrong = 0` được xem là từ đã được giới thiệu nhưng chưa bắt đầu review.
- Những từ này vẫn thuộc nhóm `Từ mới`, dù đã có `UserVocabulary`.

## Memory Levels (6 cấp độ)

| Level | Label | Điều kiện | Màu |
|---|---|---|---|
| 0 | Từ mới | Chưa có `UserVocabulary` | gray |
| 1 | Đến hạn | `nextReviewAt <= now` hoặc `interval == 0` sau khi đã review | red |
| 2 | 1 ngày | `interval == 1` | orange |
| 3 | 2-3 ngày | `interval in [2, 3]` | amber |
| 4 | 1 tuần | `interval in [4, 7]` | green |
| 5 | 1 tháng+ | `interval >= 8` | blue |

## SM-2 Algorithm

Mỗi lần student đánh giá flashcard (đúng/sai):

```ts
if (correct) {
  interval   = interval === 1 ? 3 : Math.round(interval * easeFactor)
  easeFactor = Math.max(1.3, easeFactor + 0.1)
} else {
  interval   = 1
  easeFactor = Math.max(1.3, easeFactor - 0.2)
}
interval = Math.min(interval, 30)
nextReviewAt = now + interval * 86400000
```

**Giải thích:**
- Đúng: nhân khoảng cách với easeFactor (mỗi lần nhớ tăng 0.1)
- Sai: reset về 1 ngày, ease giảm 0.2
- Khoảng ôn tối đa là 30 ngày; mọi rating và phép tính ngày ôn đều áp dụng mức trần này
- easeFactor luôn ≥ 1.3 (không xuống quá thấp)

## API Endpoints

### `GET /api/student/flashcard`
Lấy danh sách từ cho một phiên flashcard (filter `?hsk=HSK1`).

Quy tắc phiên học:
- Từ đã có `UserVocabulary` luôn được phép ôn lại, kể cả chưa đến hạn.
- Từ chưa từng luyện được tách bucket `new`.
- Mỗi phiên chỉ thêm tối đa 20 từ mới để tránh đẩy toàn bộ backlog vào một lần học.
- Phiên `mode=reinforce` ("Ôn tự do để củng cố") chỉ lấy tối đa 30 từ đã review, ưu tiên `nextReviewAt` gần nhất; không trộn thêm từ mới.

```ts
Response: {
  words: VocabularyWithUserRecord[], // review words + max 20 new words
  reviewWords: number,
  newWordsAvailable: number,
  newWordsIncluded: number,
  newWordsPerSession: 20,
  levels: MemoryLevelSummary[],
}
```

### `POST /api/student/flashcard`
Cập nhật SM-2 sau khi đánh giá:

```ts
Request: { vocabId: string, correct: boolean }
Response: { interval: number, nextReviewAt: string, easeFactor: number }
```

### `GET /api/student/flashcard/stats`
Thống kê flashcard:

```ts
Response: {
  byLevel: { level: 0-5, count: number, label: string, color: string }[],
  byHsk: { hskLevel: string, learned: number, total: number }[],
  totalLearned: number,
  newWords: number,
  masteryPercentage: number,  // từ đã đạt level 4+
}
```

## Student UI

### Library Page (`/home/student/flashcard`)
- Daily task card (số từ cần ôn hôm nay)
- Memory bar chart 6 levels
- HSK breakdown (mỗi cấp bao nhiêu từ đã học/tổng)
- Nút "Học" để bắt đầu session

### Active Session (`/home/student/flashcard/[hskLevel]`)
- 3D flip card (Space để lật)
- Hiển thị ảnh minh hoạ đầu tiên ở mặt trước khi từ vựng có `imageUrls`
- Chữ Hán trên mặt trước dùng cỡ `text-3xl`; pinyin mặc định ẩn và có nút để người học hiện/ẩn theo nhu cầu
- Badge cho biết item là từ, cụm từ, câu hay ngữ pháp; câu/ngữ pháp dài tự xuống dòng thay vì bị cắt
- 4 nút đánh giá: Sai (←) / Khó / Đúng / Dễ (→)
- Progress bar theo số từ unique đã hoàn tất trong session
- Kết quả:
  - accuracy theo lần trả lời đầu tiên
  - số từ phải làm lại
  - XP earned
  - weak words list unique

## Seed Vocabulary (Lesson Complete)

Khi student hoàn thành lesson → `POST /api/lessons/[id]/complete`:
→ Upsert `UserVocabulary` cho mỗi từ trong bài ở trạng thái `introduced` (chưa bắt đầu review).
→ Không ghi đè spaced repetition đã có.

## TTS

Mỗi từ có `audioUrl` (đã generate sẵn). Card hiển thị nút phát âm. Khi audio đang phát, icon loa pulse và có vòng sóng lan ra để người học nhận biết trạng thái phát; bấm lần nữa để dừng.
