# Authentication System

## Overview

Auth uses **Auth.js / NextAuth v5** with the **Credentials** provider. User identity,
password hashes, role, and enabled/disabled state live in the `users` table.
Each new login is tracked in `user_login_sessions` so teachers can audit and revoke access.

## Data Model

`User` contains:

- `email` unique login identifier.
- `passwordHash` bcrypt hash. `null` means the account cannot log in until a teacher resets the password.
- `enabled` controls account access.
- `role` is `student` or `teacher`.
- `passwordMustChange` records whether the current password was generated as a temporary password.

`UserLoginSession` contains:

- `loginAt`, `lastSeenAt`, and `expiresAt` for the session timeline.
- `lastHeartbeatAt` and `lastInteractionAt` for near-real-time student presence.
- `currentPath` and `currentArea` for the current student workspace without query strings or form data.
- `logoutAt` when the user explicitly logs out.
- `revokedAt` and `revokeReason` when a teacher terminates access.
- `ipAddress` and a capped `userAgent` captured from the login request.

`UserSessionActivity` stores a compact navigation history:

- one row per contiguous visit to a path, linked to both user and login session;
- `path` without query string or fragment and a server-generated Vietnamese `area` label;
- `startedAt` / `lastSeenAt` for estimated dwell time;
- `heartbeatCount` and `interactionCount` as coarse activity signals, never typed content or form values.

A session is active only while it has not been logged out or revoked and has not expired.
Closing a browser cannot be observed reliably, so `lastSeenAt` is the authoritative last-activity
signal and is updated at most once every five minutes.

## Student Presence

The authenticated student and admin layouts mount a client activity tracker. While the tab is visible, it sends a heartbeat
immediately after navigation and every 60 seconds. Pointer, keyboard, and scroll activity only set a
local interaction flag; the next heartbeat records the server receive time and never sends typed
content. Hidden tabs do not continue sending heartbeats.

`POST /api/activity/heartbeat` authenticates the user, binds the update to the current
`loginSessionId`, accepts only paths allowed for that role (`/home/student`, `/admin`, or
`/home/teacher`), and maps the path to a safe Vietnamese activity label on the server. The legacy
student endpoint remains compatible. A heartbeat on the same path extends the current activity row;
changing paths creates a new history row, keeping storage proportional to navigation rather than time.
Returning to the same path after more than 10 minutes also creates a new row, so an inactive browser
gap is never counted as continuous usage.

Admin presence states are derived as follows:

- **Online:** valid login session, heartbeat within 2 minutes, interaction within 5 minutes.
- **Idle:** valid login session and heartbeat within 2 minutes, but no interaction within 5 minutes.
- **Offline:** valid login session without a heartbeat in the last 2 minutes.
- Ended sessions are not considered online even if their last heartbeat is recent.

Presence is operational visibility rather than a security signal. `lastSeenAt` and the login-session
validity checks remain authoritative for authentication and revocation.

## Login Flow

1. `/login` posts email/password through Auth.js credentials sign-in.
2. `src/auth.ts` finds `User` by email.
3. Auth rejects disabled accounts and accounts without `passwordHash`.
4. Auth compares the password with bcrypt.
5. Auth creates a `UserLoginSession` with a 30-day expiry and stores only its ID in the encrypted JWT.
6. Each authenticated session check validates that row and updates `lastSeenAt` when needed.
7. JWT/session exposes `session.user.id`, `session.user.role`, `session.user.email`, and `session.user.name`.

JWTs created before session tracking was deployed remain compatible but are not represented in the
session table. They become fully tracked after the user signs in again.

## Server-Side Auth Check

```ts
const session = await auth();
if (!session?.user?.id) {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

const dbUser = await prisma.user.findUnique({
  where: { id: session.user.id },
  select: { id: true },
});
```

Teacher/admin routes must also check role:

```ts
if (session?.user?.role !== "teacher") {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```

## Account Management

Teacher/admin users manage accounts in `/admin/accounts`.

- Create account: inserts/updates `User`, hashes the provided or generated password.
- Reset password: writes a new bcrypt hash and enables the account.
- Disable account: sets `enabled = false`.
- Role changes are stored directly on `User.role`.
- Disabling an account or resetting/reissuing its password revokes all active sessions.

Teachers manage presence and tracked sessions in `/admin/user-sessions`. The page refreshes every 30
seconds, supports separate presence/session filters, and shows the current student area, latest
heartbeat, login time, end/expiry time, device, IP, and session status. Summary cards distinguish
online users, users active today, valid sessions, and total sessions.
Each tracked session has a **Lịch sử** action. It opens the selected user's latest 200 navigation
visits across all login sessions with area/path, start and last-seen timestamps, estimated duration,
coarse interaction/heartbeat counts, device, and IP. Existing sessions with a current path receive one
neutral backfill point when the activity-history migration is applied; older navigation cannot be
reconstructed.
The history groups visits into usage periods. Consecutive visits belong to the same period when the
next visit begins no more than 10 minutes after the previous visit was last seen. The period total is
the elapsed time from its first `startedAt` to its final `lastSeenAt`; a gap over 10 minutes starts a
new period. This is an estimate with heartbeat granularity, not billing-grade timekeeping.
Accounts created before session tracking that do not have a `user_login_sessions` row are still
shown with the status **Chưa có dữ liệu phiên**. Tracked rows are ordered by the most recent
heartbeat/last-seen/login timestamp, with untracked accounts at the end.
All timestamps on this page are explicitly formatted in `Asia/Ho_Chi_Minh` (UTC+7), independent of
the browser or server timezone.
The current PostgreSQL columns use `timestamp without time zone` and contain Vietnam-local wall-clock
values. Session read queries therefore apply `AT TIME ZONE 'Asia/Ho_Chi_Minh'` before Prisma/JSON
serialization; otherwise Prisma would label the local value as UTC and the browser would add seven
hours a second time.
Revoking an active session blocks it on the user's next authenticated request.

## Student password change

Students can change their password in `/home/student/settings`. The form requires the current
password, a new password of 8–72 characters, and matching confirmation. `PATCH
/api/profile/password` authenticates the request, requires a tracked login session, rate-limits failed
or repeated attempts, verifies the current bcrypt hash, rejects reuse of the current password, and
stores a bcrypt hash with cost 12. A successful change clears `passwordMustChange`, preserves the
current login session, and revokes every other valid login session for that account.

## Environment Variables

```env
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="random-secret-string"
DATABASE_URL="postgresql://..."
```
