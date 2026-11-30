# LinguaCraft — Phân tích nghiệp vụ multi-tenant

Ngày phân tích: 2026-11-30. Trạng thái: đề xuất để duyệt, chưa phải đặc tả đã chốt hay backend đã triển khai.

Phạm vi: dự án FunChinese trong repository này và bản xem trước `ui_ux/main.html`. Không có nghiên cứu khách hàng thực tế trong lần phân tích này. Ưu tiên giáo viên độc lập trước là giả định theo tài liệu đầu vào, đang chờ chủ sản phẩm xác nhận.

## 1. Sản phẩm bán giá trị gì?

**Đề xuất:** LinguaCraft giúp giáo viên/trung tâm vận hành một vòng dạy–học hoàn chỉnh: tổ chức lớp → phân phối nội dung → giao bài → học viên thực hành → phản hồi → nhìn thấy tiến bộ. Multi-tenant là cách phục vụ nhiều đơn vị độc lập; không phải giá trị cuối cùng để người dùng trả tiền.

| Nhóm | Người trả tiền | Công việc cần hoàn thành | Giá trị nên chứng minh |
| --- | --- | --- | --- |
| Personal | Giáo viên sở hữu workspace | Dạy nhiều lớp mà không chia nhỏ nội dung, bài nộp và kết quả sang nhiều công cụ | Tạo lớp và nhận bài nộp đầu tiên nhanh; ít thời gian theo dõi thủ công |
| Organization | Chủ/quản lý trung tâm | Phân công nhiều giáo viên, giữ quyền sở hữu nội dung, theo dõi các lớp | Giáo viên thấy đúng lớp; quản lý nắm tình hình mà không hỏi từng người |
| Học viên | Không mặc định là người trả phí SaaS | Biết học gì, làm gì tiếp theo, nhận phản hồi | Không bỏ sót deadline; xem rõ tiến độ và nhận xét |
| Tự học độc lập | Ngoài hợp đồng workspace | Tiếp tục HSK, flashcard và thói quen học hiện có | Không bị gián đoạn khi rời lớp hoặc khi trung tâm thay đổi gói |

Định vị ban đầu nên là nền tảng dạy/học tiếng Trung có sẵn learning engine. Kiến trúc có thể mở rộng ngôn ngữ, nhưng chưa đủ cơ sở khẳng định đã có nội dung hoặc chuyên môn IELTS/JLPT/TOPIK tương đương.

## 2. Đối chiếu với code thực tế

| Nguồn trong repository | Điều đã kiểm tra | Ý nghĩa nghiệp vụ |
| --- | --- | --- |
| `src/auth.ts`, `prisma/schema.prisma` → User/Role | Identity toàn cục; role teacher/student | Chưa mô tả được cùng người là owner tại A và student tại B |
| Schema → Class, ClassMember, ClassLesson, ClassSupplementaryCourse | Có lớp, thành viên lớp, tiến độ giảng dạy và khóa bổ sung | Tái sử dụng luồng lớp, không tạo một mô hình lớp thứ hai chỉ để làm SaaS |
| Schema → Course/Chapter/Lesson, LessonProgress | Cấu trúc nội dung và tiến độ người học đã có | Phải phân biệt quyền sở hữu nội dung với quyền sử dụng và tiến độ |
| `src/app/api/admin/classes/route.ts` → GET | Lọc tên/trạng thái, chưa giới hạn tenant | Không thể mở trung tâm thứ hai chỉ bằng workspace switcher |
| `src/app/api/admin/assignments/[assignmentId]/grade/[submissionId]/route.ts` | Chấm theo submissionId; kiểm tra role teacher; điểm 0–10, totalScore = score × 10 | Cần thêm tenant, lớp phụ trách và quan hệ assignment–submission; không thiết kế lại thang điểm tùy ý |
| `src/lib/xp.ts`, `docs/features/classes.md` | XP lớp tăng cho mọi lớp đang mở của người học | Với nhiều trung tâm cần gắn nguồn hoạt động, tránh thành tích ở A làm tăng leaderboard B |
| Schema, `src/lib/media-storage.ts`, `scripts/exam-worker.ts` | Chưa có Tenant/Membership/Plan/Subscription; storage và worker đã có | Tái sử dụng nhưng cần bổ sung scope xuyên suốt |

Tài liệu assignments mô tả request chấm theo totalScore 0–100; endpoint thực tế nhận score 0–10. Ưu tiên hành vi source khi thiết kế UI nối API.

`MULTITENANT_OVERVIEW.txt` nhắc NestJS/BullMQ và ví dụ repository kiểu MongoDB; đó không phải stack backend đang có. Không cần di chuyển framework để chứng minh mô hình kinh doanh.

## 3. Từ điển nghiệp vụ cần dùng nhất quán

| Khái niệm | Định nghĩa và ranh giới |
| --- | --- |
| User | Danh tính đăng nhập toàn cục. Khóa Membership A không đồng nghĩa khóa User ở mọi nơi |
| Tenant / Workspace | Đơn vị sở hữu hoạt động dạy học. Chọn một tên trong giao diện: “Không gian giảng dạy”; dùng workspace trong tài liệu kỹ thuật |
| Membership | Quan hệ User–Workspace: vai trò, trạng thái, ngày tham gia. Không thay thế Enrollment |
| Enrollment | Quyền học trong một lớp/khóa cụ thể. Membership student không tự mở tất cả khóa của trung tâm |
| Course | Bộ nội dung Course → Chapter → Lesson; không có nghĩa là một lịch khai giảng |
| Class | Lần tổ chức giảng dạy: giáo viên, học viên, lịch và tiến độ. Nhiều lớp dùng cùng khóa |
| Branch | Đơn vị vận hành bên trong Organization; chưa phải tenant riêng. Quyền theo chi nhánh phải được định nghĩa nếu muốn dùng |
| Subscription | Hợp đồng sử dụng nền tảng giữa workspace và LinguaCraft |
| Tuition | Khoản học phí giữa học viên và giáo viên/trung tâm; không cộng lẫn vào doanh thu SaaS |

**Ví dụ xuyên suốt:** Mai sở hữu lớp riêng A, dạy tại trung tâm B và học ở C. Chuyển workspace phải thay đổi vai trò, menu và dữ liệu. Rời B không xóa tài khoản Mai, nội dung của B hoặc quyền owner ở A.

## 4. Vai trò, phạm vi và quyền lợi gói

Quyền hiệu lực = danh tính hợp lệ + workspace hoạt động theo chính sách + membership hợp lệ + permission + phạm vi tài nguyên + entitlement. Thao tác tạo/tốn tài nguyên còn phải qua quota. Không gộp tất cả thành điều kiện `role === teacher`.

| Vai trò đề xuất | Được làm | Giới hạn quan trọng |
| --- | --- | --- |
| Platform operator | Tenant, gói, vận hành nền tảng | Không mặc định đọc bài nộp/điểm riêng. Hỗ trợ có cấp quyền riêng và audit |
| Owner | Cấu hình, subscription, thành viên, vận hành | Không đọc dữ liệu tenant khác; chuyển ownership cần xác thực và lưu lịch sử |
| Admin | Vận hành workspace, phân công giáo viên | Không tự chuyển ownership hoặc thay billing owner |
| Teacher | Dạy, giao/chấm bài, xem tiến độ lớp phụ trách | Không mặc định quản lý tất cả lớp, nhân sự hay tài chính |
| Accountant | Học phí và báo cáo tài chính được cấp | Không cần đọc bài nộp, audio hay đáp án học viên |
| Student | Nội dung được ghi danh và kết quả bản thân | Không đọc điểm/bài riêng của học viên khác |

Personal mặc định một owner kiêm giáo viên. Mời giáo viên thứ hai phải chuyển sang Organization; đổi loại workspace không tự đổi gói. Ngược lại, mua gói cao hơn không tự thay đổi loại workspace.

**Cần quyết định:** MVP cho một người nhiều role trong cùng workspace hay một role chính? Đề xuất thiết kế dữ liệu hỗ trợ nhiều role, UI MVP chỉ dùng các role mặc định. Nếu role vừa cho phép vừa hạn chế, cần chính sách rõ; không tự suy ra “role cao nhất thắng”.

## 5. Hành trình và ngoại lệ

### J1 — Từ đăng ký tới buổi dạy đầu tiên

Chọn Personal/Organization → đặt tên workspace → khởi tạo owner và gói → chọn/tạo khóa → tạo lớp → mời học viên → học viên chấp nhận → ghi danh → giao bài → nhận bài nộp → phản hồi.

Điểm kích hoạt đề xuất: **có ít nhất một học viên thật nhận và nộp một bài trong lớp**, không chỉ tạo workspace. Checklist onboarding phải dẫn đến kết quả này. Gửi lại thao tác tạo workspace không được tạo hai workspace hoặc hai subscription.

### J2 — Mời và ghi danh

Lời mời: pending → accepted / expired / revoked. Membership: invited → active → suspended / removed. Enrollment có vòng đời riêng.

- Email đã có User: liên kết identity hiện có sau xác thực, không tạo tài khoản trùng.
- Lời mời có lớp cụ thể: khi chấp nhận, kiểm tra lại lớp còn mở, người mời còn quyền và còn quota.
- Học viên đã thuộc workspace: chỉ tạo Enrollment mới, không tính thành hai học viên.
- Không dùng mã lớp như bằng chứng duy nhất để cấp quyền nhân sự của workspace.

### J3 — Dạy, nộp, chấm và trả bài

Giữ mô hình DRAFT → SUBMITTED → GRADED hiện có. Giao lại bài, lần nộp, nộp muộn, thay deadline và sửa điểm phải được thể hiện rõ thay vì chỉ có “Đã hoàn thành”. Giữ ngữ nghĩa grade.reassign hiện tại cho đến khi có quyết định sửa.

Chấm lại cần lưu người sửa/lý do/thời điểm; không phát XP trùng. Khóa nội dung câu hỏi khi đã có bài nộp, hoặc tạo revision mới. Chuyển giáo viên không làm mất bài đã giao hay tên người chấm trước đây.

### J4 — Kết thúc lớp hoặc rời trung tâm

Class hiện có trạng thái active/closed. Đóng lớp giữ lịch sử, chốt leaderboard, chặn ghi danh mới và chỉnh lịch/thành viên theo hành vi hiện có. Không đồng nghĩa xóa lớp hoặc thu hồi toàn bộ quyền tự học.

Khi rời workspace: thu hồi quyền truy cập mới; giữ bài nộp và grade của trung tâm theo chính sách lưu trữ cần chốt. Không xóa identity toàn cục. Học viên còn được xem/tải kết quả cũ đến mức nào là quyết định sản phẩm, chưa có chính sách được xác nhận.

### J5 — Từ Personal lên Organization

Giữ tenant ID, URL hợp lệ, lớp, nội dung, memberships và lịch sử. Owner tiếp tục giữ quyền. Bật khả năng mời nhiều giáo viên theo quota gói. Đề xuất chưa cho hạ ngược Organization → Personal trong MVP; phải giải quyết nhân sự/chi nhánh đang hoạt động trước.

## 6. Ownership và tính riêng tư của việc học

| Dữ liệu | Phạm vi đề xuất | Điều phải tránh |
| --- | --- | --- |
| Identity, tùy chọn cá nhân | Global user | Trung tâm A vô hiệu hóa đăng nhập của user tại B |
| Catalog từ vựng/đề hệ thống | Platform + quyền sử dụng | Nhân bản toàn catalog cho mỗi tenant hoặc để tenant sửa bản gốc |
| Khóa, lớp, bài do trung tâm tạo | Tenant | Giáo viên nghỉ việc mang ownership nội dung của trung tâm sang workspace riêng |
| Submission/grade/attendance | Tenant + learner + assignment/class | Truy xuất chỉ bằng ID; lộ bài từ lớp/tenant khác |
| Tiến độ tự học | User + tài nguyên/phiên bản | Bắt người học reset tiến độ vì rời trung tâm |
| Tiến độ khóa giao tại lớp | Tenant/enrollment + nội dung/phiên bản | Học xong ở A tự mở khóa bài hoặc tính hoàn thành ở B mà không có chính sách |
| XP tổng và streak | Có thể giữ hồ sơ cá nhân toàn cục | Cho phép trung tâm suy ra lịch sử học riêng ở nơi khác |
| Leaderboard lớp | Chỉ hoạt động đủ điều kiện cho lớp đó | Cộng XP của mọi lớp mở như hiện tại khi đã multi-tenant |

Catalog nên có phiên bản/published revision. “Dùng nội dung chung” khác “sao chép và chỉnh sửa”: bản sao thuộc tenant và cần lưu nguồn; bản liên kết dùng revision đã chọn. Cập nhật catalog không được âm thầm đổi đề đã thi hoặc bài đang được chấm.

## 7. Gói, quota và hai dòng tiền

Giá trong overview và UI hiện tại chỉ là minh họa, chưa có bằng chứng willingness-to-pay hoặc chi phí vận hành. Không dùng chúng làm báo giá đã chốt.

| Hạn mức | Định nghĩa đề xuất cho MVP | Ngoại lệ cần xử lý |
| --- | --- | --- |
| Học viên | Số User khác nhau có membership student active trong tenant | Một user học 3 lớp tính 1; lời mời đang chờ có giữ chỗ hay không cần quyết định |
| Giáo viên | Owner kiêm dạy + teacher active; đếm user duy nhất | Role admin/accountant không mặc nhiên tiêu suất giáo viên |
| Lớp | Lớp đang mở | Lớp đóng không mất lịch sử; cần giới hạn lưu trữ riêng nếu cần |
| Storage | Dữ liệu tenant sở hữu, gồm upload đang giữ chỗ | File dùng chung không tính lặp; xóa phải phản ánh sau khi tác vụ hoàn tất |
| AI | Đơn vị tiêu thụ có thể giải thích, theo kỳ | Reserve trước job; hoàn quota khi thất bại theo chính sách; retry không tính hai lần |

Quota phải kiểm tra đồng thời tại thời điểm ghi dữ liệu; hiển thị thanh usage không đủ. Khi hạ gói dưới mức đang dùng, đề xuất ngừng tạo mới đối với tài nguyên vượt hạn mức và hướng dẫn xử lý, không xóa dữ liệu để ép vừa quota.

Subscription đề xuất: trialing → active → past_due → restricted → canceled; mốc grace period, ngày hiệu lực downgrade và quyền đọc/export còn mở. Tenant bị đình chỉ vì vận hành là trạng thái khác subscription quá hạn. Không để một khoản thanh toán trễ tự xóa lớp/bài nộp.

MVP thu phí SaaS có thể ghi nhận thủ công trước, với người xác nhận và audit; chưa cần gateway ngay. Chỉ công bố active khi đã xác minh việc ghi nhận. Nếu tích hợp gateway sau này, webhook phải idempotent và việc trả lại trang “thành công” không đủ làm bằng chứng thanh toán.

Tuition giai đoạn sau cần khoản phải thu, kỳ học, miễn/giảm, tiền thu, số dư, hoàn/điều chỉnh và lịch sử. Không sửa một ô “doanh thu” rồi coi là sổ học phí. Việc thu hộ, hoàn tiền và đối soát giữa platform/tenant phải được chủ sản phẩm chốt trước khi tích hợp thanh toán.

## 8. Các quy tắc để giao việc và nghiệm thu

| ID | Quy tắc đề xuất | Ví dụ kiểm tra |
| --- | --- | --- |
| BR-01 | Membership và quyền được xét theo workspace đang truy cập | Mai là teacher A, student B: vào B không có quyền chấm |
| BR-02 | Enrollment không được suy ra chỉ từ membership | Student của A chưa vào lớp X không đọc được bài riêng của X |
| BR-03 | Bài nộp thuộc đúng assignment, lớp và tenant | Submission của Y ghép vào URL assignment X bị từ chối |
| BR-04 | Teacher chỉ thao tác lớp được phân công | Teacher cùng tenant nhưng không phụ trách X không xem/chấm bài X |
| BR-05 | Chuyển Personal → Organization giữ dữ liệu | Cùng tenant ID và tất cả lớp/bài/grade còn nguyên sau chuyển |
| BR-06 | Hạ gói không xóa lịch sử | Khi quá quota, vẫn thấy dữ liệu; tạo mới bị chặn có lý do |
| BR-07 | Bỏ membership không xóa User | User vẫn đăng nhập và dùng workspace khác/tự học |
| BR-08 | XP được gắn nguồn và cấp đúng một lần | Retry chấm không tăng thêm; bài A không tăng leaderboard B |
| BR-09 | Đóng lớp giữ kết quả | Vẫn đọc grade cũ, không nhận thêm enrollment |
| BR-10 | Nội dung platform và tenant phân biệt được | Tenant không sửa bản gốc; bản private không xuất hiện ở tenant khác |
| BR-11 | Tiền SaaS và tuition tách báo cáo | Thanh toán học phí không làm tăng SaaS revenue |
| BR-12 | Không cấp quyền qua giao diện | Gọi trực tiếp API bị chặn tương tự nút bị ẩn; media/export/job cũng được kiểm tra |

## 9. Khoảng trống của bản UI/UX hiện tại

`main.html` là bản thảo tương tác có ích để thử bố cục, chưa phải đặc tả đầy đủ của business.

| Hiện tại trong preview | Khoảng trống | Cải tiến tiếp theo trên UI FunChinese |
| --- | --- | --- |
| Đổi workspace và portal tự do | Chưa mô phỏng membership/role thực tế | Workspace switcher hiển thị role; chọn vai trò demo; trường hợp không có quyền |
| Mời thành viên rồi ghi local record | Thiếu accept/expire/revoke và ghi danh | Chi tiết lời mời + tab Học viên/Lớp đã ghi danh |
| Class.students là số và members là danh sách riêng | Có thể lệch số liệu sau mời/thêm lớp | Hiển thị Enrollment và tính count từ quan hệ |
| Khóa học phẳng | Thiếu Course → Chapter → Lesson và trạng thái mở bài | Tái hiện trình soạn nội dung và timeline lớp từ FunChinese |
| Chấm một bài mẫu | Thiếu danh sách bài nộp, deadline, giao lại, sửa điểm | Giữ màn hình grading gốc, thêm context tenant/lớp và lịch sử |
| XP/streak mẫu, tiến độ chung tenant | Chưa là trạng thái từng học viên | Dữ liệu demo per learner + enrollment; tách tự học |
| Plan Pro = 5 teachers/40 classes | Khác overview: Personal Pro 1 teacher/lớp không giới hạn | Chốt catalogue plan; không coi giá/quota JS là chính sách |
| Business 899.000đ, 20 teachers, 100 classes | Số do prototype bổ sung, không được chốt trong yêu cầu | Gắn “đề xuất” hoặc thay bằng gói chờ cấu hình |
| Lớp quota đếm cả lớp đóng | Khác định nghĩa active-class đề xuất | Usage ghi rõ cách đếm và tình huống vượt quota |
| Branding và website giới thiệu | Chưa có quyền publish, trạng thái public/private, xử lý lead | Bổ sung draft/preview/publish và hộp lead tối thiểu sau foundation |

Không cần thêm nhiều màn hình đẹp trước khi làm rõ những quan hệ trên. Cải tiến nên giữ dashboard bài chờ chấm, lịch, menu lớp/khóa/bài và sidebar học viên của FunChinese; đưa workspace/role vào ngữ cảnh chung.

## 10. Phạm vi MVP và thứ tự bàn giao

**MVP dùng được:** Personal, một owner/teacher, tenant isolation, member/invite/enrollment, khóa/lớp/bài tập/grade, student portal và quyền sử dụng learning engine hiện có. Gói và entitlement có dữ liệu quản lý được; thanh toán có thể vận hành thủ công. Chưa cần CRM đầy đủ, payroll, chi nhánh, custom roles, custom domain hay nhiều ngôn ngữ.

| Lát cắt | Giá trị kiểm chứng | Điều kiện đạt |
| --- | --- | --- |
| U1: workspace và role | Một người hiểu mình đang ở đâu và được làm gì | BR-01, mất quyền, workspace trống/khóa, chuyển workspace khi có form chưa lưu |
| U2: thành viên → lớp | Owner mời và đưa đúng người vào đúng lớp | BR-02; lời mời hết hạn/trùng; enrollment không trùng; quota hiển thị rõ |
| U3: giao → nộp → trả bài | Vòng dạy–học hoàn chỉnh | BR-03/04/08/09; deadline, giao lại, sửa điểm và xem kết quả |
| U4: gói và usage | Người dùng hiểu giới hạn và cách tiếp tục | BR-06/11; past_due, downgrade, read-only và retry |
| U5: Organization nhỏ | Mời teacher thứ hai và phân công lớp | BR-05; Teacher thấy đúng lớp; owner đổi phân công mà không mất lịch sử |

Các lát U1–U4 trước tiên có thể minh họa trong main.html, sau đó triển khai server với cùng tiêu chí. Prototype đạt tiêu chí UI không có nghĩa đạt các tiêu chí bảo mật phía server.

## 11. Đo hiệu quả, không chỉ đếm tài khoản

- Activation: số workspace có lớp + học viên active + bài nộp đầu tiên trong cửa sổ N ngày / số workspace tạo hợp lệ. N cần chọn trước thử nghiệm.
- Teaching loop completion: lớp có ít nhất một bài được giao, nộp và phản hồi trong kỳ / lớp active có bài đến hạn trong kỳ.
- Thời gian phản hồi: trung vị và p90 từ submittedAt đến lần grade đầu tiên; tách bài nộp lại.
- Workspace retention: tỷ lệ cohort còn hoạt động dạy/học ở tuần 4; định nghĩa hoạt động trước khi đo, không lấy đăng nhập đơn thuần.
- Tín hiệu học tập: tỷ lệ nộp đúng hạn, hoàn thành theo enrollment và thay đổi kết quả theo nội dung tương đương; không dùng XP đơn lẻ làm bằng chứng năng lực.
- Khả năng kinh doanh: tiền SaaS thực nhận, chi phí AI/storage/notification theo tenant và số yêu cầu hỗ trợ. Chưa có baseline để đặt mục tiêu số hoặc kết luận lợi nhuận.

## 12. Các quyết định cần chốt

1. Khách hàng đầu tiên: giáo viên độc lập hay trung tâm? Nếu trung tâm trước, nhiều teacher + phân công lớp phải vào MVP, chưa đồng nghĩa phải làm payroll/CRM.
2. Có bắt buộc thu học phí trong MVP không, hay chỉ ghi nhận/tracking thủ công?
3. Nội dung hiện tại thuộc platform, giáo viên hay một đơn vị legacy? Không mặc định mọi khóa đã có đều được chia sẻ thương mại.
4. Học viên rời lớp/tenant được xem kết quả và nội dung cũ đến đâu?
5. Cách tính learner/teacher seat, giữ chỗ lời mời và quota AI?
6. Thời gian trial/grace, quyền khi quá hạn và chính sách downgrade?
7. Ai là owner của workspace legacy, ai xác nhận ánh xạ tài khoản và lớp cũ?

**Xung đột kế hoạch cần ghi nhận:** SAAS_PLAN.md định hướng V1/V2 chia sẻ DB và Legacy Center; overview mới yêu cầu bảo toàn tự học độc lập. Không đưa toàn bộ tiến độ cá nhân vào tenant legacy chỉ vì thuận tiện migration. Cần phân loại ownership từng nhóm dữ liệu và kiểm tra V1 không thể thấy tenant mới trước khi mở onboarding. URL, repo và topology trong kế hoạch cũ chưa được xác nhận lại cho LinguaCraft.

## 13. Cách dùng agent này ở lượt sau

“Đọc ui_ux/business/AGENTS.md và ANALYSIS.md. Phân tích sâu luồng [tên luồng], đối chiếu source liên quan, cập nhật rule/ngoại lệ/tiêu chí nghiệm thu. Chưa sửa UI cho đến khi mình yêu cầu.”

Khi chuyển sang thiết kế: chọn một lát U1–U5, dùng business rules làm tiêu chí, rồi cải tiến main.html trên nền UI FunChinese. Không gọi agent phụ hoặc design skill mặc định.
