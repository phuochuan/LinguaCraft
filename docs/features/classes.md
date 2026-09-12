# Classes & Schedule

## Overview

Giáo viên tạo và quản lý lớp học. Học sinh tham gia lớp qua mã 6 ký tự. Lịch hàng tuần + buổi học cụ thể.

## Data Model

### Class
```
id, name, description, joinCode (unique 6-char),
teacherId, courseId, scheduleNote,
isActive, closedAt, createdAt, updatedAt
```

### ClassMember
```
classId, userId, joinedAt
xpAtJoin, xpAtClose, classXp
@@unique([classId, userId])
```

### ClassSchedule
```
id, classId, dayOfWeek (1=T2...7=CN),
startTime ("08:00"), endTime ("10:00"),
location (String?), isOnline (Boolean)
```

### ClassSession
```
id, scheduleId, classId, date (specific DateTime),
startTime, endTime, location, isOnline,
status (SCHEDULED | ONGOING | COMPLETED | CANCELLED),
cancelReason, cancelledBy, makeupForSessionId
```

Ngoại lệ lịch học dùng `ClassSession` thay vì sửa lịch tuần:

- ngày nghỉ là một session `CANCELLED` tại ngày gốc;
- ngày học bù là session `SCHEDULED` liên kết 1–1 qua `makeupForSessionId`;
- ngày bù là tùy chọn; xoá ngày nghỉ sẽ xoá luôn ngày bù liên quan;
- lịch tuần gốc vẫn giữ nguyên cho các tuần khác.

### ClassLesson
```
classId, lessonId, completedAt, note
@@unique([classId, lessonId])
```

### ClassSupplementaryCourse
```
classId, courseId, createdAt
@@unique([classId, courseId])
```

`Class.courseId` tiếp tục là khoá học chính. `ClassSupplementaryCourse` cho phép một lớp gắn thêm nhiều khoá ở tab **Kiến thức bổ sung** mà không thay đổi hoặc mất tiến độ khoá chính.

## Class Flow (Teacher)

### 1. Create Class
**`POST /api/admin/classes`**
```ts
Request: { name, description?, courseId?, scheduleNote? }
// Auto-generate joinCode (6 random alphanumeric chars)
Response: { id, name, joinCode, ... }
```

### 2. Manage Members
**`POST /api/admin/classes/[classId]/members`** — add student
```ts
Request: { email: string }
// Tìm user theo email → tạo ClassMember
// Auto-create Submission (DRAFT) cho các existing CLASS assignments
```

**`DELETE /api/admin/classes/[classId]/members`**
```ts
Request: { userId: string }
// Xóa ClassMember
```

### 3. Manage Schedules
**`POST /api/admin/classes/[classId]/schedules`**
```ts
Request: {
  dayOfWeek: 1-7,
  startTime: "08:00",
  endTime: "10:00",
  location?: string,
  isOnline?: boolean
}
```

**`PUT /api/admin/classes/[classId]/schedules/[scheduleId]`** — update
**`DELETE /api/admin/classes/[classId]/schedules/[scheduleId]`** — delete

**`POST /api/admin/classes/[classId]/schedule-exceptions`** — báo ngày nghỉ và ngày bù tùy chọn

```ts
Request: {
  scheduleId: string,
  cancelledDate: "YYYY-MM-DD",
  cancelReason?: string,
  makeup?: {
    date: "YYYY-MM-DD",
    startTime: "08:00",
    endTime: "10:00",
    location?: string,
    isOnline?: boolean
  } | null
}
```

**`DELETE /api/admin/classes/[classId]/schedule-exceptions/[sessionId]`** — gỡ ngày nghỉ và ngày bù

### 4. Class Lesson Timeline
**`GET /api/admin/classes/[classId]/lessons`**
```ts
Response: {
  course: Course | null,
  chapters: {
    id, title,
    lessons: {
      id, title, completedAt, note, completionRate
    }[]
  }[]
}
// completionRate = % students đã hoàn thành
```

**`PUT /api/admin/classes/[classId]/lessons`**
```ts
Request: { lessonId: string, completedAt?: Date, note?: string }
// upsert ClassLesson → auto-seed vocabulary cho all class members
```

### 5. Class Detail
**`GET /api/admin/classes/[classId]`**
```ts
Response: {
  class: Class,
  members: { id, name, email, xp, level, streakDays, joinedAt }[],
  schedules: ClassSchedule[],
  assignments: Assignment[],
  course: Course | null
}
```

`GET /api/admin/classes/[classId]/lessons?courseId=...` trả timeline của một khoá bổ sung đã gắn với lớp. `PUT` dùng chung cho bài của khoá chính và khoá bổ sung.

### 4.1. Kiến thức bổ sung

- `GET /api/admin/classes/[classId]/supplementary-courses` — danh sách khoá bổ sung.
- `POST /api/admin/classes/[classId]/supplementary-courses` với `{ courseId }` — import/gắn một khoá có sẵn.
- `DELETE /api/admin/classes/[classId]/supplementary-courses` với `{ courseId }` — gỡ khoá và các mốc `ClassLesson` của khoá đó khỏi lớp; không xoá tiến độ cá nhân hoặc dữ liệu ôn tập học sinh đã có.
- Khi giáo viên đánh dấu bài đã dạy, bài được mở cho học sinh và từ vựng của bài được seed giống khoá chính. Flashcard và quiz cá nhân hoá tự động nhận phạm vi từ những bài đã mở này.

### 6. Close Class
**`POST /api/admin/classes/[classId]/close`**

- đặt `Class.isActive = false` và lưu `closedAt`;
- chụp `User.xp` hiện tại vào `ClassMember.xpAtClose`;
- khóa tham gia lớp và các thao tác sửa thành viên/lịch/tiến độ;
- lớp vẫn xuất hiện trong admin để xem leaderboard đã chốt.

Leaderboard lớp xếp theo `ClassMember.classXp`, đồng hạng nếu bằng XP. `addXP()` tăng bộ đếm này cho mọi lớp đang mở mà user đang tham gia; đóng lớp khiến điểm dừng tăng tự động.

## Student Class Flow

### 1. Preview Class (before joining)
**`GET /api/classes/join?code=HSK2A`**
```ts
Response: {
  teacherName, schedule, studentCount, courseTitle?
}
// Public endpoint — không cần auth
```

### 2. Join Class
**`POST /api/classes/join`**
```ts
Request: { joinCode: string }
// Tạo ClassMember
// Tạo DRAFT Submissions cho các existing CLASS assignments
// Redirect → /home/student/courses hoặc /home/student/schedule
```

### 3. View Schedule
**`GET /api/student/schedule`**
```ts
Query: ?week=2026-04-07  (ISO date)
Response: {
  weekDays: {
    date: string, dayOfWeek: 1-7,
    sessions: {
      id, classId, className, teacherName,
      startTime, endTime, location, isOnline,
      status: "TODAY" | "SCHEDULED" | "ONGOING" | "COMPLETED"
    }[]
  }[]
}
```

`week` được truyền dưới dạng ngày local `YYYY-MM-DD`, không dùng `toISOString()` để tránh lùi một ngày ở múi giờ Việt Nam. Backend cũng parse date-only theo local timezone trước khi dựng các ngày trong tuần; nhờ đó trạng thái hoàn thành và mapping ngày nghỉ không bị lệch ngày.

**Status logic:**
```ts
const now = new Date()
const sessionStart = new Date(`${date}T${startTime}`)
const sessionEnd = new Date(`${date}T${endTime}`)

if (sessionStart <= now <= sessionEnd) status = "ONGOING"
else if (sessionEnd < now) status = "COMPLETED"
else if (date === today) status = "TODAY"
else status = "SCHEDULED"
```

## UI Pages

### Teacher: Class List (`/admin/classes`)
- Card per class: name, student count, join code, linked course
- Filter trạng thái: đang hoạt động / đã đóng / tất cả; mặc định chỉ hiện lớp đang hoạt động
- Create new class button
- Toggle publish/unpublish
- Delete (cascade: members, schedules, sessions)

### Teacher: Class Detail (`/admin/classes/[id]`)
- **Members tab:** list, search, add by email, remove
- **Schedule tab:** weekly slots, add/edit/delete
- **Lessons tab:** course timeline, mark lesson complete
- **Kiến thức bổ sung tab:** import nhiều khoá học có sẵn, xem timeline riêng và mở bài cho học sinh
- **Assignments tab:** linked assignments
- **Leaderboard tab:** toàn bộ thứ hạng theo XP kiếm được trong thời gian tham gia lớp

### Student: Schedule (`/home/student/schedule`)
- Week view: T2-T7 + CN
- Day selector tabs
- Session cards: class name, teacher, time, location/online
- Status badge (TODAY/SCHEDULED/ONGOING/COMPLETED)
- Ngày nghỉ hiển thị lý do và thông tin ngày bù nếu có; ngày bù có badge riêng và chỉ rõ buổi gốc.
- "Join online" button (hiện link Zoom/Meet nếu `isOnline=true`)
- Auto-refresh mỗi phút

### Student: Class Join Flow
- Input: mã 6 ký tự
- Preview: thông tin lớp trước khi join
- Confirm → tạo ClassMember

### Student: HSK Leaderboard

- Chọn cấp HSK cao nhất từ các lớp đang mở mà học viên đang tham gia.
- Gom học viên của tất cả lớp đang mở có cùng cấp HSK, không phân biệt lớp hoặc khóa học cụ thể.
- Xếp theo `ClassMember.classXp`; một học viên thuộc nhiều lớp cùng cấp chỉ xuất hiện một lần với `classXp` cao nhất để tránh cộng trùng.
- Học viên thấy Top 3 đủ điều kiện cùng hạng/XP của chính mình; leaderboard riêng từng lớp phía giáo viên vẫn giữ nguyên.

## Join Code

6 ký tự alphanumeric (A-Z, 0-9), unique, không phân biệt hoa thường.
Generated bằng:
```ts
const joinCode = Math.random().toString(36).substring(2, 8).toUpperCase()
```

## Class → Assignment Relationship

Khi tạo CLASS assignment → auto-tạo DRAFT Submission cho mỗi ClassMember.
Khi student join class → kiểm tra existing CLASS assignments → tạo DRAFT Submissions.

## Supabase Storage

Các bucket Supabase:
- `lesson-images` — thumbnail bài học
- `vocab-audio` — audio từ vựng (uploaded, not generated)
- `audio_question` — audio câu hỏi listening
