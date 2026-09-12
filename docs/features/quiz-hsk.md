# Quiz cá nhân hóa theo lớp

## Phạm vi học tập

Trang `/home/student/quiz` chỉ mở từ vựng thuộc:

1. lớp đang hoạt động mà học sinh là thành viên;
2. bài học đã được giáo viên đánh dấu `ClassLesson.completedAt`;
3. trình độ HSK của khóa học gắn với lớp.

Logic phạm vi dùng chung nằm trong `src/lib/flashcard-server.ts`. Học sinh không có bài đã dạy sẽ chưa thể bắt đầu quiz.

## Cá nhân hóa

Trong tập từ đã được học, `src/lib/personalized-quiz.ts` chia thứ tự ưu tiên:

1. từ đến hạn ôn hoặc có số lần sai lớn hơn số lần đúng;
2. từ mới/chưa có lịch sử trả lời;
3. từ đã vững và chưa đến hạn ôn.

Phạm vi này gồm cả `WORD`, `PHRASE`, `SENTENCE`, `GRAMMAR`. Câu fallback đổi cách hỏi theo `contentType`; đáp án nhiễu ưu tiên item cùng loại. Câu AI đã duyệt có thể kiểm tra dịch/nghe/điền chỗ trống/cách dùng ngữ pháp.

Các từ trong cùng một nhóm được đảo thứ tự để phiên luyện không lặp lại hoàn toàn. Quiz không lấy từ ngoài phạm vi bài đã dạy làm câu hỏi chính.

Sau khi chọn từ, hệ thống tạo bộ câu hỏi hybrid:

- tối đa khoảng 70% là `AiQuestion` đã duyệt, liên kết đúng `vocabularyId`, thuộc một trong các loại UI hỗ trợ: `MULTIPLE_CHOICE`, `FILL_BLANK`, `LISTENING`, `TRANSLATION`;
- phần còn lại là câu chọn nghĩa được tạo trực tiếp từ `Vocabulary`;
- mỗi từ chỉ xuất hiện một lần trong một phiên;
- mỗi từ chỉ dùng tối đa một câu AI, được chọn ngẫu nhiên nếu có nhiều câu đã duyệt;
- không gọi model AI khi học sinh bắt đầu quiz.

Câu AI chỉ được dùng khi có 2–4 options không trùng, `correctAnswer` trùng chính xác một option và nội dung không rỗng. Prefix `A.`, `B.`... được loại bỏ trước khi lưu session. Câu không hợp lệ tự fallback về câu chọn nghĩa.

## Tạo session

`POST /api/practice/start`

```ts
{ level: 1 | 2 | 3 | 4 | 5 | 6, durationMinutes: 5 | 10 | 15 }
```

- 5 phút: tối đa 10 câu.
- 10 phút: tối đa 12 câu.
- 15 phút: tối đa 15 câu.
- Quiz kết hợp câu chọn đáp án, nghe–chọn từ, dịch nhanh và điền chỗ trống. Các loại AI được phân bổ cân bằng trong phần câu AI để một phiên ít bị lặp một dạng.
- Đáp án nhiễu ưu tiên nghĩa khác trong cùng HSK; chỉ fallback sang HSK khác khi không đủ.
- Không sinh đáp án giả dạng `Đáp án khác N`.
- Audio và image được lưu dưới dạng S3 object key trong session; API resolve thành presigned URL khi trả client.
- Nếu câu AI không có `imageUrl` hoặc chỉ có chuỗi rỗng, session dùng ảnh đầu tiên của vocabulary; nếu vocabulary cũng không có ảnh thì không hiển thị ảnh.
- Khi tạo phiên mới, các phiên quiz cá nhân hóa `doing` cũ của cùng user được chuyển thành `expired`. AI Quiz không bị ảnh hưởng.

Đáp án đúng được lưu server-side trong JSON `PracticeSession.questions` và bị loại khỏi response public.

Mọi câu hỏi bắt buộc có audio phát âm của từ vựng, bao gồm cả câu AI. Nếu vocabulary chưa có `audioUrl`, API start gọi Azure Speech, upload buffer trực tiếp lên private S3 và cập nhật `Vocabulary.audioUrl` trước khi tạo session. Việc tạo audio được giới hạn concurrency để tránh dồn request lên Azure. Không có fallback sang `edge-tts` hoặc provider khác. Nếu thiếu cấu hình Azure hoặc không thể chuẩn bị đủ audio, API không tạo một session thiếu âm thanh mà trả lỗi để người dùng thử lại.

Với câu AI, màn làm bài không tự hiển thị thêm chữ Hán để tránh lộ đáp án, nhưng nút audio luôn được hiển thị theo yêu cầu sản phẩm. Chữ Hán, audio và `explanation` vẫn xuất hiện ở màn review sau khi nộp.

## Làm bài và resume

`GET /api/practice/[sessionId]` kiểm tra authentication, ownership và loại session trước khi trả câu hỏi. Client lưu tạm đáp án trong `sessionStorage`, nên refresh trong cùng tab vẫn tiếp tục được.

Timer dựa trên `expiresAt` của server. Client tự submit khi đồng hồ về 0; server có grace period ngắn để hấp thụ độ trễ mạng.

`POST /api/practice/next` là compatibility endpoint đã ngừng hoạt động và trả HTTP 410. Quiz dùng bộ câu hỏi cố định, không append câu giữa phiên.

## Submit và chấm điểm

`POST /api/practice/[sessionId]/submit`

```ts
{
  answers: {
    [questionId]: string,
    _meta?: { [questionId]: { timeMs: number } }
  }
}
```

- Chuẩn hóa đáp án về Unicode NFC, gộp whitespace và trim trước khi so sánh.
- Mỗi câu đúng: `XP_REWARDS.QUIZ_CORRECT`.
- Chuỗi từ 5 câu đúng liên tiếp: `XP_REWARDS.QUIZ_STREAK_BONUS`.
- Submit dùng transaction và conditional update `status = doing`; chỉ một request có thể claim session và trao thưởng.
- Trong transaction: lưu `PracticeSession`, tạo `QuizSession`, cập nhật `UserVocabulary`, XP, streak và `DailyActivity`.
- Cập nhật `UserVocabulary` dùng chung bộ lập lịch với flashcard: đáp án đúng tương ứng `good`, sai tương ứng `again`, và `interval` tối đa 30 ngày.
- `durationSec` là thời gian thực tế, giới hạn không vượt quá thời lượng đã chọn.

Nếu request đến sau `expiresAt` cộng grace period:

- session có status `expired`;
- vẫn chấm và trả kết quả để học sinh ôn lại;
- không cộng XP/streak;
- không cập nhật `UserVocabulary` hoặc `DailyActivity`.

## Tương thích dữ liệu cũ

Session mới có marker `quizKind = "class-personalized"` trong từng câu hỏi. Các session quiz HSK cũ dùng `answer`, hoặc cặp `correctAnswer`/`originalAnswer`, vẫn được đọc. Session AI có contract khác và bị từ chối tại endpoint quiz cá nhân hóa.

## Review

Trang `/home/student/quiz/[sessionId]/review` hiển thị điểm, XP, streak, câu đúng/sai, audio và ảnh. Khi reload, API resolve lại các S3 object key thành presigned URL mới. Phiên quá hạn có thông báo rõ rằng kết quả không được tính thưởng.

## AI Quiz

Tab AI Quiz được ẩn khỏi navigation học sinh. Ngân hàng câu hỏi đã duyệt của feature này được tái sử dụng trong Quiz cá nhân hóa; code và dữ liệu cũ chưa bị xóa để tránh phá session lịch sử.

## Luyện đề

Navigation student có tab `/home/student/mock-exam`. Hiện trang này chỉ hiển thị trạng thái “đang được phát triển, sớm sẽ trở lại”; chưa gọi API, chưa tạo session và chưa thay đổi tiến độ học tập.
