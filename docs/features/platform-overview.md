# FunChinese Platform Overview

## Product and roles

FunChinese is a Chinese-learning platform focused on HSK study. Authenticated users have one of two
roles: students learn and submit work; teachers administer learning content, classes, assignments,
exams, accounts, feedback, notifications, and operational settings.

## Student workspace

The student workspace is under `/home/student` and includes:

- dashboard progress, XP, streaks, class information, and recent learning activity;
- published courses, chapters, lessons, and lesson progress;
- flashcards using spaced repetition and personalized vocabulary state;
- standard HSK quizzes and AI Quiz sessions with review screens;
- HSK mock exams in learning or exam mode;
- assignments, schedule, Hanzi writing practice, and account settings.

Availability and progress are personalized. A published item can still be locked by course sequence or
class teaching progress. The live chatbot context may summarize only the signed-in student's own
classes, assignments, schedule, and aggregate learning progress.

## Teacher workspace

The teacher workspace is primarily under `/admin`, with a teacher home under `/home/teacher`. It
supports account and login-session management, classes and schedules, courses and lessons,
vocabulary, assignments and grading, question banks, AI questions, HSK exam creation/review,
student feedback, notifications, STT testing, and settings.

The chatbot may summarize non-sensitive totals and class metadata for a teacher. It does not expose
student identities or private student content through its live database context.

## Learning data

Core learning records include published courses/chapters/lessons, vocabulary entries, lesson
progress, spaced-repetition state, quiz/practice sessions, assignments/submissions, daily activity,
XP, streaks, badges, and exam attempts. Feature-specific behavior is documented in the other files in
`docs/features/` and is indexed for FunChinese AI.

## Privacy boundary for FunChinese AI

FunChinese AI combines versioned feature documentation with a small live database snapshot built by
fixed server queries. It may read published learning content and an authenticated user's authorized,
non-sensitive summary. It cannot browse arbitrary tables, run model-generated SQL, modify data, or
read secrets, credentials, contact identifiers, network/device audit fields, private submissions, or
another student's personalized records.

## User activity timing

Visible authenticated student and teacher/admin layouts emit a heartbeat every 60 seconds. The system
stores only a safe pathname, server-generated area label, timestamps, and coarse heartbeat/interaction
counts. It never records typed text. A path change or a gap longer than 10 minutes starts a new visit.
Admin history groups visits separated by at most 10 minutes into one usage period and reports the
estimated elapsed time for each period.
