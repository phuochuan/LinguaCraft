# Flashcard Session Refactor

## Product Goal

Làm flashcard phản ánh chất lượng ghi nhớ thật, thay vì chỉ đo việc user có đi hết queue hay không.

## Canonical States

- `introduced`: từ đã được giới thiệu trong lesson nhưng chưa bắt đầu review bằng flashcard
- `new`: từ sẵn sàng cho phiên học đầu tiên
- `overdue`: từ đã vào SRS và đang đến hạn ôn
- `oneDay`, `twoThreeDays`, `oneWeek`, `oneMonth`: các mốc trí nhớ sau khi đã review

## Data Semantics

- `UserVocabulary` record có `timesCorrect = 0` và `timesWrong = 0` được hiểu là:
  - từ đã được giới thiệu
  - chưa bắt đầu review thật sự
  - vẫn phải hiển thị là `new`
- Lesson completion được phép seed `UserVocabulary`, nhưng seed này không được tự biến từ thành `overdue`.

## Session Rules

- Session total = số từ unique trong queue ban đầu sau khi đã filter theo `tier`
- Nếu user bấm `again`:
  - từ bị đẩy về cuối queue
  - result phải ghi nhận đây là một từ yếu trong phiên
- Nếu user bấm `hard`, `good`, hoặc `easy`:
  - từ được hoàn tất cho phiên hiện tại

## Result Rules

- `accuracy` = số từ đúng ngay lần đầu / session total
- `retriedCount` = số từ từng bị `again` ít nhất một lần
- wrong words list chỉ chứa từ unique, không duplicate
- XP:
  - `5 XP` cho mỗi từ hoàn tất
  - `+2 XP` bonus cho mỗi từ đúng ngay lần đầu

## Dashboard Rules

- `masteryPercentage` chỉ tính level 4 + level 5
- `totalLearned` = số từ đã thực sự review ít nhất một lần
- homepage/library phải tách rõ:
  - từ đến hạn
  - từ mới sẵn sàng học
  - mastery dài hạn

## API Rules

- `POST /api/student/flashcard` chỉ được update vocab thuộc eligible scope của student
- `GET /api/student/flashcard`, `GET /api/student/flashcard/stats`, và dashboard focus phải dùng cùng eligibility rule
