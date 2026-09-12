# Web Push Notifications

FunChinese dùng Firebase Cloud Messaging (FCM) để đưa các notification sẵn có ra thiết bị của học viên.

## Luồng hoạt động

1. Học viên mở menu thông báo và bấm **Bật thông báo trên thiết bị**.
2. Browser xin quyền, đăng ký `firebase-messaging-sw.js`, lấy FCM token và gửi token về `POST /api/student/push-subscriptions`.
3. Token được lưu theo user trong `push_subscriptions`; một user có thể có nhiều thiết bị.
4. Khi server tạo notification chấm bài hoặc tiếp nhận góp ý, Firebase Admin gửi push đến toàn bộ token của user.
5. Token hết hạn/không hợp lệ được tự xóa sau lần gửi thất bại.

## Lịch nhắc tự học hằng ngày

- Tại `/home/student/schedule`, học viên chọn một giờ nhắc mỗi ngày và bật/tắt lịch nhắc.
- Trình duyệt yêu cầu quyền thông báo ngay khi học viên lưu một lịch đang bật; API chỉ bật lịch khi tài khoản đã có ít nhất một thiết bị nhận push.
- Giờ nhắc được lưu cùng múi giờ IANA của thiết bị (ví dụ `Asia/Ho_Chi_Minh`) để vẫn đúng khi học viên di chuyển.
- Worker `npm run study-reminder:worker` kiểm tra lịch định kỳ, tạo notification trong app và gửi FCM. `lastSentOn` chống gửi trùng trong cùng ngày địa phương, kể cả khi có nhiều worker.

### Safari trên iPhone/iPad

iOS/iPadOS chỉ cấp quyền Web Push cho web app đã được thêm vào Màn hình chính. Học viên cần mở FunChinese
bằng Safari, chọn **Chia sẻ → Thêm vào Màn hình chính**, mở lại từ biểu tượng FunChinese rồi bấm bật thông báo.
Web App Manifest và Apple web-app metadata được khai báo ở cấp ứng dụng để hỗ trợ luồng cài đặt này.

Khi học viên mở website với thông báo chưa đọc, linh vật gấu trúc hiển thị thông báo mới nhất trong
bong bóng hội thoại. Học viên có thể mở/đánh dấu đã đọc, kéo linh vật sang vị trí khác hoặc ẩn linh vật
trong lần truy cập hiện tại. Việc ẩn không được lưu lâu dài nên lần truy cập đầy đủ sau linh vật xuất
hiện lại bình thường.

## Cấu hình bắt buộc

- Client build-time: `NEXT_PUBLIC_FIREBASE_VAPID_KEY`
- Server runtime: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`

Nếu thiếu cấu hình client, nút bật thông báo báo rõ VAPID key chưa được cấu hình. Nếu thiếu Firebase Admin credentials, notification trong app vẫn hoạt động và push được bỏ qua an toàn.

## Gửi thủ công từ Admin

- Trang `/admin/notifications` thay mục thử nghiệm STT trên menu.
- Admin tìm học viên theo tên/email, chọn tối đa 100 người, nhập tiêu đề, nội dung và đường dẫn nội bộ tùy chọn.
- `POST /api/admin/notifications` kiểm tra role teacher, tạo notification trong app và gửi FCM đến các thiết bị đã đăng ký.
