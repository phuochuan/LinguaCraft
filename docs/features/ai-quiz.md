# AI Quiz

## Overview

Ngân hàng câu hỏi AI dựa trên từ vựng, được giáo viên duyệt trước khi tái sử dụng trong quiz cá nhân hóa. Luồng batch hiện dùng **DeepSeek** để tạo câu hỏi.

## Data Model

### AiQuestion
```
id, vocabularyId, vocabulary (relation)
questionText: string    // "学习 có nghĩa là gì?"
correctAnswer: string   // nghĩa đúng hoặc chữ Hán
options: Json           // ["A. Học", "B. Ăn", "C. Ngủ", "D. Chơi"]
hskLevel (1-6), type (QuestionType)
explanation: string?
imageUrl: string?       // URL ảnh minh hoạ từ AI tạo
difficulty: "easy"|"medium"|"hard"
generatedBy: "DeepSeek"|"fallback"|legacy provider name
status: "pending"|"approved"|"rejected"  ← teacher phê duyệt
reviewedBy, reviewedAt
promptUsed, createdAt
```

## AI Question Generation

### Single (`POST /api/admin/ai-questions/generate`)
Teacher chọn 1 từ vựng → sinh câu hỏi cho từ đó.

### Batch (`POST /api/admin/ai-questions/generate-batch`)
```ts
Request: { vocabularyIds: string[] }
```
- Xử lý từng batch 3 từ để giới hạn kích thước response và dễ fallback theo từng nhóm
- Mỗi từ sinh 5 câu hỏi ngắn, đa dạng nhưng phù hợp người mới:
  1. **MEANING** — hỏi nghĩa tiếng Việt
  2. **PINYIN** — hỏi cách đọc
  3. **FILL_IN_BLANK** — điền vào chỗ trống
  4. **LISTENING** — nghe và chọn chữ Hán
  5. **USAGE/TRANSLATION** — cách dùng hoặc dịch nhanh
- System prompt bám HSK thực tế của từng từ, giới hạn câu Trung ngắn, dùng ngữ cảnh đời sống quen thuộc và đáp án nhiễu là lỗi nhầm hợp lý.
- Prompt nhận `contentType` và không cắt nội dung `SENTENCE`/`GRAMMAR`; với ngữ pháp, câu `USAGE` kiểm tra câu áp dụng cấu trúc đúng và `FILL_IN_BLANK` kiểm tra thành phần của mẫu.
- Image: thử Wikimedia Commons API, fallback → Picsum
- Audio của vocabulary được tạo bằng Azure Speech và lưu private S3 khi quiz cần dùng.
- **Fallback:** nếu DeepSeek lỗi hoặc trả câu không hợp lệ → dùng local generation

## Teacher AI Questions UI

**`/admin/ai-questions`**

| Filter | Mô tả |
|---|---|
| Status | pending / approved / rejected |
| HSK | HSK1-6 |
| Search | tìm theo từ vựng |

Features:
- Stats bar: Tổng / Pending / Approved / Rejected
- Thống kê độ bao phủ từ vựng: phần trăm và số lượng từ có ít nhất 1 câu hỏi AI trên tổng số từ vựng
- Bulk approve/reject (chọn nhiều → action)
- Per-row approve/reject buttons
- Xem chi tiết câu hỏi + image + explanation

## Student AI Quiz Flow

### Setup (`/home/student/ai-quiz`)
- Stats: số câu hỏi có sẵn theo từng HSK level
- Chọn HSK level để quiz
- Chọn thời gian
- Nút "Bắt đầu"

### Start (`POST /api/student/ai-quiz`)
```ts
Request: { hskLevel: number, durationMin: number }
```
1. Fetch approved `AiQuestion` records cho user's vocabulary ở level đó
2. Shuffle + take limit based on duration (≈ 1 câu/min)
3. Create `PracticeSession` (reuse model, source = "ai-quiz")
4. Return sessionId

### Active Quiz (`/home/student/ai-quiz/[sessionId]`)
Khác với HSK quiz:
- **Full-screen purple theme**
- Câu hỏi có thể có `imageUrl` (hiển thị ảnh minh hoạ)
- Audio playback cho listening-type questions
- Timer countdown

### Submit + Review (`/home/student/ai-quiz/[sessionId]/review`)
- Accuracy %
- Per-question review: đáp án đúng + explanation + image
- XP earned + streak

## API Reference

| Method | Endpoint | Auth | Mô tả |
|---|---|---|---|
| GET | `/api/student/ai-quiz` | Student | Available counts by HSK |
| POST | `/api/student/ai-quiz` | Student | Start AI quiz session |
| GET | `/api/student/ai-quiz/[sessionId]` | Student | Session status + remaining time |
| POST | `/api/student/ai-quiz/[sessionId]` | Student | Submit answers |
| GET | `/api/admin/ai-questions` | Teacher | List AI questions |
| POST | `/api/admin/ai-questions` | Teacher | Bulk approve/reject |
| GET | `/api/admin/ai-questions/[id]` | Teacher | Single AI question |
| PUT | `/api/admin/ai-questions/[id]` | Teacher | Edit AI question |
| DELETE | `/api/admin/ai-questions/[id]` | Teacher | Delete |
| POST | `/api/admin/ai-questions/generate` | Teacher | Generate for 1 vocab |
| POST | `/api/admin/ai-questions/generate-batch` | Teacher | Batch generate |

## DeepSeek Integration

```ts
// src/lib/ai.ts (conceptual)
const response = await fetch("https://api.deepseek.com/chat/completions", {
  headers: {
    Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
  },
  body: JSON.stringify({
    model: "deepseek-chat",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt },
    ],
  })
})
```

Fallback: local template-based generation nếu API fail.
