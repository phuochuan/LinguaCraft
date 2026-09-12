# Student Feedback

## Student submission

Học sinh gửi góp ý từ mục `Góp ý & ý tưởng` trong student layout qua `POST /api/student/feedback`.

- Loại: `IDEA`, `FEEDBACK`, `BUG`.
- Tiêu đề không bắt buộc, tối đa 120 ký tự.
- Nội dung từ 10 đến 3.000 ký tự.
- Mỗi học sinh gửi tối đa 5 phản hồi trong một giờ.
- Bản ghi mới có trạng thái `NEW`.

## Admin inbox

Trang `/admin/feedback` là hộp thư read-only dành cho teacher/admin.

- Hiển thị thống kê tổng số, chưa xem, ý tưởng và báo lỗi.
- Tìm theo tiêu đề, nội dung, tên hoặc email người gửi.
- Lọc theo loại và trạng thái.
- Phân trang 20 bản ghi mỗi trang, mới nhất trước.
- Bấm một bản ghi để xem toàn bộ nội dung và thông tin người gửi.

`GET /api/admin/feedback` yêu cầu teacher session và trả về danh sách, thống kê cùng metadata phân trang.
