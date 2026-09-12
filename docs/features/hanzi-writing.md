# Luyện chữ Hán

## Mục tiêu

Luyện khả năng nhớ và viết Hán tự từ vốn từ học sinh đã luyện qua flashcard. Tính năng đứng sau "Luyện đề" trong menu học sinh.

## Điều kiện chọn chữ

- Chỉ dùng `Vocabulary.contentType = WORD`.
- Chỉ dùng bản ghi `UserVocabulary` của chính học sinh đã được luyện qua flashcard (`timesCorrect > 0` hoặc `timesWrong > 0`).
- Mỗi phiên lấy ngẫu nhiên tối đa 20 mục từ.
- Một từ nhiều Hán tự được giữ thành một mục; học sinh phải viết lần lượt đủ mọi Hán tự theo đúng thứ tự của từ.

## Luồng học

1. Học sinh mở `/home/student/hanzi-writing`; chỉ sau khi bấm **Bắt đầu**, hệ thống mới tạo và hiển thị phiên viết.
2. Màn hình chỉ hiện nghĩa, pinyin và ô viết trống; Hanzi Writer chạy với `showCharacter: false` và `showOutline: false` nên không hiện shadow/outline/chữ mẫu.
3. Học sinh viết bằng cùng engine `hanzi-writer` đang dùng trong phần luyện viết của Flashcard.
4. Engine kiểm tra thứ tự, hướng và vị trí từng nét ngay khi học sinh viết.
5. Nét đúng được chấp nhận và chuyển sang nét tiếp theo; nét sai báo lỗi và yêu cầu viết lại. Sau 3 lần sai ở cùng một nét, shadow của nét đúng xuất hiện để gợi ý.
6. Khi nét đúng, đường vẽ của học sinh fade nhanh sang nét thư pháp chuẩn của Hanzi Writer, đồng thời ô viết phát sáng xanh nhẹ để xác nhận.
7. Với từ nhiều Hán tự, học sinh viết lần lượt chữ 1, chữ 2... cho đến khi hoàn thành toàn bộ từ rồi mới chuyển sang mục từ tiếp theo.

Kết quả luyện chữ không cập nhật lịch SM-2. Việc nhớ flashcard và kỹ năng viết được giữ độc lập để tránh một lần viết sai làm mất trạng thái đã thuộc nghĩa của từ.

## XP

- Mỗi chữ hoàn thành với tối đa 3 lần sai nhận 2 XP.
- Mỗi chữ hoàn thành với từ 4 lần sai trở lên nhận 1 XP.
- XP được ghi ở server theo từng chữ trong `QuizSession` mode `writing`; một chữ trong cùng phiên không thể nhận XP hai lần.

## API

### `GET /api/student/hanzi-writing/session`

Trả về tối đa 20 mục từ:

```ts
{
  items: Array<{
    characters: string[];
    vocabularyId: string;
    sourceHanzi: string;
    pinyin: string;
    meaningVi: string;
  }>;
  eligibleCount: number;
  sessionSize: number;
}
```

Route luôn kiểm tra đăng nhập và user còn tồn tại.

### `POST /api/student/hanzi-writing/session`

Ghi nhận một chữ đã hoàn thành với `{ sessionId, character, characterIndex, vocabularyId, mistakes }` và trả về `xpEarned`, `newXP`. `characterIndex` giúp phân biệt cả trường hợp một từ lặp lại cùng Hán tự. Route xác thực chữ thuộc đúng phiên của học sinh và chống cộng XP trùng.
