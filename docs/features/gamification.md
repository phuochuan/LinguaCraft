# XP & Gamification System

## Overview

Hệ thống điểm thưởng và cấp bậc khuyến khích học sinh học tập đều đặn.

## XP Rewards

```ts
XP_REWARDS = {
  LESSON_COMPLETE:     3,   // hoàn thành 1 bài học
  FLASHCARD_REVIEW:    1,   // trả lời đúng flashcard
  QUIZ_CORRECT:        1,   // mỗi đáp án đúng trong quiz
  QUIZ_STREAK_BONUS:   2,   // khi streak câu trả lời ≥ 5
  ASSIGNMENT_SUBMIT:   5,   // bài tập được chấm đạt
  COURSE_COMPLETE:    12,   // hoàn thành 1 khóa học
}
```

## Levels

| Level | Tên | XP tối thiểu | Icon | Màu |
|---|---|---|---|---|
| 0 | Học sinh mới | 0 | seedling | gray |
| 1 | Đồng | 300 | bronze-medal | amber |
| 2 | Bạc | 1,000 | silver-medal | slate |
| 3 | Vàng | 3,000 | gold-medal | yellow |
| 4 | Bạch Kim | 7,500 | platinum | cyan |
| 5 | Kim Cương | 15,000 | diamond | purple |

`getLevelFromXP(xp)` trả về:
```ts
{
  current: { name, min, color },
  next: { name, min, color } | null,
  progress: number  // 0-100 (phần trăm tiến độ đến level tiếp)
}
```

## Streak System

### Data Model
```
User.streakDays    Int       ← số ngày liên tiếp
User.maxStreak     Int       ← kỷ lục streak
User.lastStudyDate DateTime  ← ngày học cuối
```

### Update Logic (`updateStreak(prisma, userId)`)
```ts
today = date(today)
yesterday = today - 1 day
lastStudy = date(user.lastStudyDate)

if (!lastStudy || lastStudy < yesterday):
  // Bỏ qua ≥1 ngày → reset
  newStreak = 1
elif lastStudy === yesterday:
  // Học đúng hôm qua → tăng streak
  newStreak = user.streakDays + 1
else:
  // lastStudy === today → không thay đổi (tránh spam)
```

Sau đó:
```ts
update user: {
  streakDays: newStreak,
  maxStreak: Math.max(newStreak, user.maxStreak),
  lastStudyDate: today
}
```

### Daily XP (`addXP(prisma, userId, amount)`)
- `User.xp += amount`
- `User.level` = current level name (recalculated from XP)
- `DailyActivity.upsert({ userId, date: today })` → `xpEarned += amount`

## Daily Activity Tracking

Model `DailyActivity`:
```
userId, date (unique), xpEarned, wordsLearned, minutesStudied
```

Dùng cho:
- **Heatmap** trên dashboard (calendar view)
- **Weekly stats** trong assignment list
- **Analytics** trong admin dashboard

## Badges

### Model
```
Badge:   id, name, description, iconUrl, condition:Json
UserBadge: userId, badgeId, earnedAt
```

`condition` JSON format:
```ts
{ type: "streak", value: 7 }           // streak 7 ngày
{ type: "quiz_score", value: 100 }    // đạt 100% quiz
{ type: "words_learned", value: 100 } // học 100 từ
{ type: "lessons_completed", value: 10 }
```

Badge awarding logic check trong các API:
- `updateStreak()` → check streak badges
- Quiz submit → check score badges
- Lesson complete → check lesson count badges

## XP Sources Summary

| Nguồn | Sự kiện | XP |
|---|---|---|
| **Lesson** | Hoàn thành bài | 3 |
| **Flashcard** | Trả lời đúng | 1 |
| **Quiz** | Mỗi đáp án đúng | 1 |
| **Quiz** | Streak ≥ 5 câu | 2 |
| **Assignment** | Giáo viên chấm đạt lần đầu | 5 |
| **Course** | Hoàn thành khóa | 12 |
| **Daily** | Duy trì streak | Không cộng XP riêng |

## Dashboard Display

Student dashboard hiển thị:
- Progress bar XP đến level tiếp theo (%)
- Current level badge + name
- Streak flame icon + số ngày
- Today's XP earned
- Heatmap calendar (30 ngày gần nhất)
- Weak words count (words có timesWrong > timesCorrect)

Hạng tổng xếp trên toàn bộ tài khoản student có `enabled = true`; học viên luôn thấy hạng của mình theo dạng `#hạng / tổng học viên`, kể cả khi có từ 100 XP trở xuống. Ngưỡng trên 100 XP chỉ áp dụng cho việc xuất hiện trong Top 3 công khai. Student đã bị disable không ảnh hưởng thứ hạng.

Leaderboard lớp đọc bộ đếm độc lập `ClassMember.classXp`. Mỗi lần `addXP()` chạy, cùng số XP được cộng vào mọi membership thuộc lớp đang mở. Khi lớp đóng, membership không nhận thêm XP nên thứ hạng được chốt tự động; `xpAtJoin/xpAtClose` chỉ còn dùng làm dữ liệu audit.

Dashboard học viên chỉ hiển thị một leaderboard lớp theo cấp HSK cao nhất trong các lớp đang mở mà học viên đang tham gia. Leaderboard này gom học viên từ tất cả lớp đang mở cùng cấp HSK và xếp theo `ClassMember.classXp`. Một học viên thuộc nhiều lớp cùng cấp chỉ xuất hiện một lần; hệ thống dùng `classXp` cao nhất thay vì cộng các membership để tránh nhân đôi XP.

Học viên luôn thấy riêng hạng và `classXp` của mình trong leaderboard cấp HSK này. Phần Top 3 công khai vẫn giữ ngưỡng XP của leaderboard; người học dưới ngưỡng vẫn xem được số liệu cá nhân mà không làm lộ thêm thông tin của bạn học. Leaderboard từng lớp trong màn hình giáo viên không thay đổi.

## Library (`src/lib/xp.ts`)

```ts
// Lấy thông tin level
getLevelFromXP(xp: number): LevelInfo

// Cộng XP + cập nhật daily activity + level
addXP(prisma, userId, amount): Promise<number>

// Cập nhật streak
updateStreak(prisma, userId): Promise<number>

// Constants
LEVELS: Level[]
XP_REWARDS: Record<string, number>
```
