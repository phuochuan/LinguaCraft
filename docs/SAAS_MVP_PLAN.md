# FunChinese SaaS V2 — Detailed MVP Delivery Plan

Status: Proposed

Last updated: 2026-11-13

Target branch: `feat/saas-v2`

Parent architecture: `docs/SAAS_PLAN.md`

## 1. Delivery Principles

This plan breaks SaaS V2 into deployable milestones. Each MVP must leave V1 operational at `https://funchinese.io.vn/`, keep V2 under `https://funchinese.io.vn/v2`, and remain backward compatible with the shared PostgreSQL database and S3 bucket.

The sequence is intentionally expand-first:

1. add nullable columns or new tables;
2. deploy code that understands old and new records;
3. backfill and reconcile;
4. enable the new behavior behind a server-side gate;
5. add constraints only after verification;
6. defer destructive cleanup until V1 is retired.

UI delivery is reuse-first. Existing V1 admin and student presentation remains the canonical UI for equivalent V2 workflows. Implementing an MVP must not create a copied V2 page tree or rewrite an existing screen solely to add tenant support. Extract the existing presentation when needed, then connect it to application-path-aware clients and tenant-aware server adapters. Create new screens only for genuinely new SaaS workflows such as center selection, memberships, entitlements, audit, and superadmin operations.

No MVP may rely on UI filtering for tenant isolation. Every protected API, database query, presigned object operation, and worker execution must resolve and enforce center context on the server.

## 2. Shared Definitions

### Deployment units

```text
V1 web:              main checkout/release -> port 3004 -> /
V2 web:              feat/saas-v2 checkout/release -> port 3005 -> /v2
Vocabulary worker:   one shared compatible process
Exam worker:         one shared compatible process
Reminder worker:     one shared compatible process
Database:            funchinese_production
Object storage:      existing private S3 bucket
```

The web applications use different builds and PM2 process names. Workers use stable shared process names and are deployed independently from both web applications.

### Tenant vocabulary

- **Legacy Center:** synthetic center with stable ID `legacy`; all existing V1-owned records belong here.
- **Platform content:** content available to entitled centers and editable only by platform roles.
- **Center-private content:** content owned and editable by one center.
- **Membership:** the relationship that grants a user a role in one center.
- **Active center:** the membership selected for the current V2 session/request.

### Roles

```text
PlatformRole: SUPER_ADMIN | SUPPORT
CenterRole:   OWNER | ADMIN | TEACHER | STUDENT
MembershipStatus: INVITED | ACTIVE | SUSPENDED | REMOVED
CenterStatus: ACTIVE | SUSPENDED | ARCHIVED
```

The existing `User.role` remains untouched while V1 is online. It is a legacy compatibility field, not the V2 authorization source.

### Feature keys

```text
COURSES
VOCABULARY
ASSIGNMENTS
AI_QUESTIONS
HSK_EXAMS
CHATBOT
NOTIFICATIONS
WEB_PUSH
STUDENT_FEEDBACK
STT
HANZI_WRITING
GAMIFICATION
```

### Required checks on every MVP

- `npx prisma format`, `npx prisma validate`, and `npx prisma generate` when Prisma changes.
- Rehearse every SQL migration and backfill on a recent disposable production clone.
- `npm run lint`, focused tests, and `npm run build` for the V2 build.
- V1 read/write smoke tests before and after applying a shared-database migration.
- Center A versus Center B API isolation tests for every newly tenant-enabled resource.
- `git diff --check` and review of intended files only.
- Production database backup verification before each migration batch.
- For UI-bearing MVPs, verify that equivalent V1/V2 routes share canonical presentation, V1 visual/interaction behavior is preserved, and V2 browser traffic does not escape `/v2`.

## 3. MVP 0 — Parallel V2 Runtime

### Outcome

An authenticated V2 shell runs at `/v2` without changing the V1 build, process, routes, cookies, or traffic. No second real center is onboarded yet.

### Development scope

- Create and push `feat/saas-v2` from the reviewed `main` commit.
- Create `/root/funchinese-v2` as a second checkout/worktree or deploy an immutable V2 release there.
- Make `next.config.ts` read an explicit build-time V2 base path and port-specific environment.
- Add centralized helpers such as `appPath`, `apiPath`, `absoluteAppUrl`, and `stripAppBasePath`.
- Replace raw root paths used by login/logout, client `fetch`, redirects, image sources, manifest, Firebase service-worker registration, notification links, and callback URLs.
- Keep the existing App Router page tree canonical; do not add a mirrored `src/app/v2/**` tree. The V2 build-time base path exposes those routes below `/v2`.
- Reuse the current landing, login, admin, and student visual primitives where applicable. Add only the V2 wrapper/state needed for isolated cookies, base-path-safe navigation, and later center context.
- Give V2 Auth.js cookies distinct names and `Path=/v2`; preserve the current credentials/password/session behavior.
- Make activity-path classification understand `/v2` without changing stored V1 paths.
- Add `GET /api/health` with application version, commit, database connectivity, and no secret values.
- Add a minimal V2 landing/login shell. Hide all SaaS administration until MVP 1 authorization exists.
- Add PM2 definition/runbook for `funchinese-v2` on port `3005`.
- Add nginx `/v2` locations, preserving the prefix, long upload/STT timeouts, webhook access, and SSE buffering rules.

Likely code areas:

```text
next.config.ts
src/auth.ts
src/types/next-auth.d.ts
src/proxy.ts
src/app/manifest.ts
src/app/api/health/route.ts
src/lib/app-url.ts                    (new)
src/lib/user-activity.ts
src/components/** using raw paths
nginx/funchinese.io.vn.conf
deployment/PM2 documentation or config
```

### Database migration

None. MVP 0 must prove parallel runtime before touching shared schema.

### Tests

- V1 and V2 login sessions coexist in one browser.
- V2 requests never call root `/api` or redirect to a V1 page.
- V1 asset, login, logout, API, upload, SSE, and webhook behavior is unchanged.
- `/v2/api/health` succeeds through nginx and directly on port `3005`.
- A stopped V2 process does not affect V1.

### Rollout and rollback

- Deploy only `funchinese-v2`; do not restart V1 or workers.
- Enable nginx `/v2` only after direct-port health succeeds.
- Rollback by removing/disabling `/v2` routing and stopping `funchinese-v2`.

### Exit criteria

- V2 shell is stable under `/v2`.
- No schema changes and no V1 regression.
- Automated URL audit finds no V2 browser request escaping the base path.

## 4. MVP 1 — Tenant Identity, Legacy Center, and Authorization Core

### Outcome

The shared database has a tenant foundation, every existing user has a compatible Legacy Center membership, and V2 requests use centralized platform/center authorization. No non-legacy learning data is created yet.

### Schema migration: `saas_tenant_foundation`

Add, without removing or changing the existing `Role` enum:

```text
PlatformRole
CenterRole
MembershipStatus
CenterStatus

Center
  id, slug, name, status, timezone
  createdById?, createdAt, updatedAt, suspendedAt?

CenterMembership
  id, centerId, userId, role, status
  invitedById?, joinedAt?, createdAt, updatedAt
  unique(centerId, userId)
  indexes(userId, status), (centerId, role, status)

TenantAuditLog
  id, centerId?, actorUserId?, actorMembershipId?
  action, entityType, entityId?, metadata, ipAddress?, createdAt

User.platformRole nullable
UserLoginSession.activeCenterId nullable
UserLoginSession.originApp nullable
```

Use the stable Legacy Center identity:

```text
id: legacy
slug: legacy
name: FunChinese Legacy Center
```

### Data migration and backfill

Implement an idempotent `scripts/saas/backfill-legacy-center.ts`:

- upsert the Legacy Center;
- create one ACTIVE membership for every existing user;
- map legacy `teacher` to center `ADMIN` and legacy `student` to `STUDENT`;
- do not automatically grant `OWNER` or `SUPER_ADMIN` to every teacher;
- assign the initial `SUPER_ADMIN` explicitly through a separate command accepting an email;
- report source count, inserted count, skipped count, duplicate count, and missing-user count;
- support dry-run and fail without committing if reconciliation differs.

The initial superadmin command must be auditable and idempotent, for example:

```text
npm run saas:grant-superadmin -- --email=<explicit-email>
```

### Development scope

Create a tenant security layer:

```text
src/lib/saas/platform-auth.ts
src/lib/saas/center-context.ts
src/lib/saas/permissions.ts
src/lib/saas/audit.ts
src/lib/saas/errors.ts
```

Provide these server-only APIs:

```text
requirePlatformAdmin()
requireCenterContext()
requireCenterPermission(permission)
assertCenterResource(resourceCenterId)
withCenterTransaction(centerId, callback)
```

Additional work:

- Extend Auth.js session types with non-authoritative active-center information.
- Revalidate center, membership status, and role from PostgreSQL on every protected request.
- Add V2 center selector for users with multiple memberships.
- Store selected center only after membership verification.
- Return `403` for missing permission and normally `404` for a foreign resource ID.
- Record membership, role, center-status, and platform-role changes in `TenantAuditLog`.
- Add a kill switch such as `SAAS_MULTI_CENTER_ENABLED=false`; it must default closed.

### Database isolation work

- Create separate migration, V1 runtime, V2 runtime, and worker database credentials.
- Define the transaction-local center context contract for V2 queries.
- Do not enable broad RLS blindly in this MVP; first add policy integration tests against representative tables.
- Block creation of real non-legacy learning records until each relevant resource family has its ownership migration and tested policy in a later MVP.

### Tests

- A user with two memberships can switch only to those two centers.
- Suspended/removed membership takes effect on the next request without re-login.
- Center admin cannot call a platform endpoint.
- Platform support does not automatically receive center mutation permission.
- Legacy users still authenticate through V1.
- Backfill is idempotent and reconciles exactly to the `users` table.

### Exit criteria

- Legacy Center and memberships are reconciled.
- One explicitly chosen account can access a protected V2 platform shell.
- Central authorization helpers have unit/integration tests.
- `SAAS_MULTI_CENTER_ENABLED` remains false.

## 5. MVP 2 — Superadmin Center and Feature Management

### Outcome

Superadmin can create/suspend centers, assign owners, and centrally control feature entitlements and limits. New centers exist as administrative tenants but cannot yet use learning workflows.

### Schema migration: `saas_center_entitlements`

```text
FeatureDefinition
  key, name, description, defaultConfig, defaultLimits
  isActive, createdAt, updatedAt

CenterFeature
  id, centerId, featureKey, enabled
  config, limits, enabledAt?, disabledAt?, updatedById?, updatedAt
  unique(centerId, featureKey)

CenterSetting
  centerId unique, theme, themeMode, locale, timezone
  branding JSON, updatedById?, updatedAt
```

Seed all feature keys in an idempotent script. Seed Legacy Center with all currently operating features enabled and limits set to compatibility/unlimited values. New centers default to no product features until superadmin explicitly enables them.

### Development scope

- Add `/v2/superadmin` shell and navigation.
- Implement center list/create/detail/suspend/reactivate.
- Implement owner invitation/assignment using an existing global `User` or a newly created identity.
- Implement feature toggle and JSON limit editor with server validation.
- Implement center settings and theme without using global `AppSetting`.
- Add summary counts only from tenant-aware queries.
- Audit every center, owner, feature, limit, and setting mutation.
- Reuse existing admin shell, table, form, dialog, theme, loading, and error components. The superadmin information architecture is new, but its generic presentation primitives must not be duplicated.
- Add shared feature services:

```text
requireCenterFeature(featureKey)
getCenterEntitlements(centerId)
enforceCenterLimit(centerId, limitKey, transactionalUsageQuery)
```

- Make the future center-admin navigation derive from both permission and entitlement.

Likely API areas:

```text
src/app/api/superadmin/centers/**
src/app/api/superadmin/features/**
src/app/api/superadmin/users/**
src/app/superadmin/**
src/lib/saas/features.ts
src/lib/saas/limits.ts
```

### Tests

- Non-superadmin cannot enumerate centers.
- Suspended center rejects center-context access.
- Disabling a feature immediately fails the feature guard.
- Concurrent owner/feature updates remain consistent and audited.
- Invalid limit/config shapes are rejected.
- Theme resolution uses CenterSetting in V2 and AppSetting in V1.

### Rollout and rollback

- Deploy behind `SAAS_SUPERADMIN_ENABLED`.
- Keep product features disabled for non-legacy centers.
- Rollback disables the superadmin route; additive center records remain.

### Exit criteria

- Center lifecycle, owners, settings, entitlements, and audit history work end to end.
- No non-legacy center can yet reach unscoped V1 admin APIs.

## 6. MVP 3 — Center Accounts, Staff, Classes, and Schedules

### Outcome

One non-legacy center can manage its admins, teachers, students, classes, multiple class teachers, join codes, schedules, and session exceptions without seeing another center.

### Schema migration: `saas_center_classes`

```text
Class.centerId          initially default `legacy`, indexed

ClassStaff
  id, classId, membershipId, role, createdAt
  unique(classId, membershipId)
  indexes(membershipId), (classId, role)

ClassStaffRole: LEAD_TEACHER | ASSISTANT_TEACHER
```

`ClassSchedule`, `ClassSession`, `ClassMember`, `ClassLesson`, and `ClassSupplementaryCourse` inherit ownership from `Class`. Add direct `centerId` only where query plans, raw SQL, or database policy enforcement cannot safely join through the parent.

### Backfill

- Set all existing `Class.centerId = legacy`.
- Resolve each legacy `Class.teacherId` to its Legacy Center membership.
- Create a LEAD_TEACHER `ClassStaff` row per existing class.
- Reconcile class, teacher, and staff counts.
- Keep `Class.teacherId` populated for V1 compatibility; V2 authorization uses `ClassStaff`.
- Retain a database default of `legacy` while V1 creates classes. V2 code must always send explicit `centerId`.

### Development scope

- Replace V2 account listing with `CenterMembership` listing; global `User` remains the identity record.
- Add invite/create, activate, suspend, role change, and remove membership flows.
- Define duplicate-email behavior: attach the existing identity to the new center, never duplicate `User.email`.
- Update password reset/disable behavior so center admins cannot globally disable or revoke access for memberships outside their center.
- Decide and encode global-account actions as superadmin-only; center admins manage membership state.
- Tenant-scope class list/detail/create/update/close/delete.
- Tenant-scope member, schedule, session-exception, lesson timeline, supplementary-course, and join-code operations through the class.
- Add multiple teacher UI through `ClassStaff`.
- Retain the current accounts, classes, schedules, and class-detail presentation where the workflow is equivalent. Extract shared views from route files and inject membership-aware fields/actions rather than copying the pages into a V2 module.
- Make public join-code preview expose the minimum information and resolve exactly one active class.
- On joining, create/activate the STUDENT membership when policy permits, then create `ClassMember` in the same transaction.
- Introduce permissions such as:

```text
members.read, members.manage
classes.read, classes.create, classes.update, classes.manage_staff
schedules.manage
```

### Database isolation

- Add tested RLS/equivalent policies for `classes` using V1 legacy role and V2 transaction center context.
- Ensure child-table access cannot cross a foreign parent class.
- Add indexes beginning with `centerId` for center list/status queries.
- Inventory and scope every raw SQL query involving classes or users.

### Tests

- Center A staff cannot list/open/mutate Center B classes, even with a known ID.
- Center admin cannot reset or disable a user's access to another center.
- One user can be TEACHER in Center A and STUDENT in Center B.
- Assistant teacher permissions differ from lead teacher where configured.
- V1 can still create and manage Legacy Center classes through unchanged APIs.
- Concurrent join-by-code does not create duplicate membership or class membership.

### Rollout

- Enable only membership/class/schedule navigation for the pilot center.
- Keep assignments, content editing, learning progress, exams, and AI disabled until later MVPs.

### Exit criteria

- Two test centers pass the full class isolation matrix.
- A pilot owner can create staff, students, a class, a schedule, and class staff entirely in V2.

## 7. MVP 4 — Assignments, Submission, Grading, Notifications, and Private Media

### Outcome

A center can run its first complete teacher-to-student loop: assign work, submit text/media, grade it, and notify the student.

### Schema migration: `saas_assignments_notifications`

```text
Assignment.centerId       default `legacy` during compatibility window
Notification.centerId?    nullable for global/legacy notification compatibility
Notification.originApp?   V1 | V2
StudentFeedback.centerId?  nullable during backfill

CenterXpEvent
  id, membershipId, sourceType, sourceId, amount, occurredAt, appliedAt?
  unique(membershipId, sourceType, sourceId)
```

Assignment children inherit center ownership through `Assignment`. Add denormalized `centerId` to `Submission` or `Grade` only if required by direct-query policy/performance; if added, enforce consistency with the parent in service code and database tests.

### Backfill

- Copy `Assignment.centerId` from its class.
- Set existing notifications and feedback to Legacy Center when attributable to a legacy membership; document rows that cannot be attributed.
- Preserve existing root links for V1 notifications.
- Do not rewrite existing S3 object keys.

### Development scope

- Tenant-scope assignment CRUD, assignees, question attachment, submissions, and grading.
- Reuse the current teacher assignment, student assignment, submission, and grading views behind tenant-aware clients/repositories; add center-specific states as composed capabilities instead of page forks.
- Verify class membership before assigning or submitting.
- Record grader membership as well as the existing legacy `teacherId` when necessary for audit.
- Record non-legacy assignment rewards as idempotent `CenterXpEvent` rows; MVP 6 projects them into center stats. Do not mutate a non-legacy user's global V1 XP.
- Add center-aware notifications and correct `originApp` links.
- Scope feedback to active center.
- Add S3 key builder:

```text
legacy existing keys:       unchanged
platform shared objects:    v2/platform/...
center assignment objects:  v2/centers/{centerId}/assignments/...
```

- Require verified DB ownership before presign/read/delete.
- Update video/image upload APIs to accept only the active center and expected resource owner.
- Add transactional entitlement/limit checks for `ASSIGNMENTS`, `NOTIFICATIONS`, and storage limits.

### Tests

- Known foreign assignment/submission/media IDs return `404`.
- A forged S3 key cannot be presigned or deleted.
- Submission user must be an eligible assignee/member of the assignment's center.
- Grade cannot be written by an unauthorized teacher.
- Duplicate grade/submit requests do not duplicate notifications or XP awards.
- V1 legacy uploads and notification links remain readable.

### Exit criteria

- Pilot center completes create assignment -> submit -> grade -> notification.
- Center A cannot discover or access Center B media.
- `ASSIGNMENTS` disablement blocks UI and APIs.

## 8. MVP 5 — Platform Catalog and Center-Private Content

### Outcome

Superadmin manages shared HSK content; entitled centers consume it and can create private copies without changing the platform source.

### Schema migration: `saas_content_ownership`

```text
ContentVisibility: PLATFORM_SHARED | CENTER_PRIVATE

Course.ownerCenterId?       null for platform-owned content
Course.visibility           default PLATFORM_SHARED
Vocabulary.ownerCenterId?   null for platform-owned content
Vocabulary.visibility       default PLATFORM_SHARED
Question.ownerCenterId?     null for platform-owned content
Question.visibility         default PLATFORM_SHARED
Exam.ownerCenterId?         null for platform-owned content
Exam.visibility             default PLATFORM_SHARED
```

Chapters, lessons, lesson vocabulary, exam revisions/assets/questions, and other children inherit ownership from their aggregate root. `AiQuestion` initially inherits the linked Vocabulary scope; add direct ownership only if standalone AI questions become a supported product concept.

### Backfill

- Mark existing courses, vocabulary, questions, HSK questions, and exams as `PLATFORM_SHARED` unless an explicit review marks them Legacy Center-private.
- Validate that every child resolves to exactly one root ownership scope.
- Build an orphan report and block constraints until it is empty.
- Preserve existing slugs and IDs so V1 links continue working.

### Development scope

- Create platform content management permission separate from center admin.
- Reuse the current course, lesson, vocabulary, question, AI-question, and exam editors. Add ownership/visibility indicators and clone actions to the shared views; do not build separate center editor copies.
- Tenant-scope course, chapter, lesson, vocabulary, question, AI-question, and exam editors.
- Center catalog queries return `PLATFORM_SHARED` plus the active center's `CENTER_PRIVATE` content.
- Shared records are read-only for centers.
- Implement “copy to center” as a transaction that clones the aggregate and remaps child IDs; never edit the shared source.
- Ensure class primary/supplementary course selection only accepts visible content.
- Extend S3 ownership prefixes to course, vocabulary, question, and exam media.
- Add entitlement checks for `COURSES`, `VOCABULARY`, `AI_QUESTIONS`, and later `HSK_EXAMS`.
- Preserve reusable parsing, block editing, TTS, and question-generation logic behind ownership-aware services.

### Database isolation

Policies implement this visibility predicate:

```text
visibility = PLATFORM_SHARED
OR ownerCenterId = activeCenterId
OR V1 role accessing an allowed legacy/platform record
```

Mutation policies are stricter: platform roles mutate shared roots; authorized center memberships mutate only their private roots.

### Tests

- Center can read but cannot update/delete a shared course.
- Center A cannot see Center B private content.
- Clone produces independent children and media ownership without modifying source.
- Foreign vocabulary/question IDs cannot be attached to a private lesson unless visible by policy.
- V1 continues reading current shared content by the same IDs.

### Exit criteria

- Pilot center can attach platform course content and create one private course copy.
- All content APIs pass read and mutation isolation matrices.

## 9. MVP 6 — Student Learning, Center Progress, and Gamification

### Outcome

Students learn inside an active center with isolated lesson progress, flashcards, quiz history, XP, streak, and leaderboard results.

### Compatibility decision

Current V1 progress tables contain unique constraints such as `(userId, lessonId)`, `(userId, vocabularyId)`, and `(userId, date)`. Removing these constraints while V1 is online would break existing Prisma `upsert` selectors. Therefore V2 uses new membership-scoped progress tables during the parallel period instead of destructively changing V1 tables.

### Schema migration: `saas_center_learning_progress`

```text
CenterMemberStats
  membershipId unique, xp, level, streakDays, maxStreak, lastStudyDate

CenterLessonProgress
  id, membershipId, lessonId, completed, completedAt?, lastViewedAt
  unique(membershipId, lessonId)

CenterVocabularyProgress
  id, membershipId, vocabularyId
  timesCorrect, timesWrong, easeFactor, interval, nextReviewAt, lastSeenAt
  unique(membershipId, vocabularyId)

CenterDailyActivity
  id, membershipId, date, xpEarned, wordsLearned, minutesStudied
  unique(membershipId, date)

CenterQuizSession
  id, membershipId, mode, source, totalQ, correctQ
  xpEarned, durationSec, results, createdAt

CenterBadgeAward
  id, membershipId, badgeId, earnedAt
  unique(membershipId, badgeId)

ExamAttempt.centerId? / membershipId? as additive ownership fields
```

Global badge definitions may remain shared. V1 tables remain unchanged and continue serving legacy routes.

### Optional Legacy Center backfill

Backfill current V1 progress into membership-scoped tables only if V2 must show legacy users' prior history. The script must:

- map each row to the user's Legacy Center membership;
- preserve SM-2 scheduling fields and timestamps;
- be idempotent;
- reconcile counts and XP totals;
- never delete or modify the V1 source rows.

During parallel operation, Legacy Center V1 remains authoritative for V1 progress. Avoid dual-write unless a tested outbox/idempotency strategy is implemented.

### Development scope

- Add `src/lib/saas/progress-repository.ts` so existing pure learning algorithms remain unchanged.
- Reuse the current student dashboard, course, lesson, flashcard, quiz, practice, Hanzi, and leaderboard presentation with membership-scoped data adapters.
- Route V2 lesson completion, last-viewed, flashcard, quiz, practice, XP, streak, badge, dashboard, and leaderboard operations through membership-scoped repositories.
- Do not update `User.xp` for a non-legacy V2 center action.
- Update class leaderboard to use membership/class-center progress while retaining current pure ranking logic.
- Bind every student request to active membership and visible class/content.
- Prepare center-aware reminder preferences and push targeting, but do not enable non-legacy reminder delivery until the shared reminder worker is upgraded in MVP 7. A reminder preference may remain user-global only if product behavior is explicitly documented.
- Add feature checks for `GAMIFICATION`, `HANZI_WRITING`, `WEB_PUSH`, and student feedback.

### Tests

- Same user has independent progress and XP in two centers.
- Completing a lesson in Center A does not unlock or award XP in Center B.
- Flashcard SM-2 values remain mathematically identical to current tests.
- Legacy V1 progress upserts continue working.
- Closed class leaderboard stops class XP exactly as before.
- Retry/idempotency tests prevent duplicate XP.
- Existing unapplied `CenterXpEvent` rows are projected exactly once into `CenterMemberStats`.

### Exit criteria

- Pilot students complete lessons, flashcards, quizzes, and see center-specific progress.
- No writes from non-legacy centers reach legacy `User.xp`, `LessonProgress`, `UserVocabulary`, or `DailyActivity`.

## 10. MVP 7 — Shared Workers, Imports, Exams, AI, and Reminders

### Outcome

One backward-compatible worker pool safely processes V1 and V2 jobs. Vocabulary imports use shared private S3 rather than a web checkout filesystem. Exams, STT, AI generation, chatbot context, and reminders enforce tenant and feature scope.

### Schema migration: `saas_worker_job_compatibility`

Add to every asynchronous job family where applicable:

```text
centerId?       nullable during expand/backfill, then required for new jobs
payloadVersion  default 1
originApp       default V1 for existing jobs
createdByMembershipId?
```

For vocabulary imports:

```text
inputObjectKey?
resultObjectKey?
```

Keep `filePath` and `resultPath` during a bounded compatibility window. For exam jobs, derive center ownership from `Exam` and also store `centerId` on the job for claim/log/audit efficiency. Add indexes such as `(status, runAfter, centerId, createdAt)` without removing current indexes until query plans are verified.

### Backfill

- Set existing job `centerId = legacy`, `payloadVersion = 1`, and `originApp = V1`.
- Do not upload old expired local vocabulary files automatically.
- For active local vocabulary jobs, copy input/result to `legacy/...` S3 keys, verify checksum, then populate object-key columns.
- Reconcile jobs by status and verify no runnable job lacks a resolvable center.

### Worker development

- Upgrade claim/lease/heartbeat/retry/recovery logic to carry center context without replacing the existing atomic row-locking foundation.
- Dispatch by `payloadVersion`; version 1 handlers remain while V1 is online.
- Resolve callbacks and notification links from `originApp`.
- Establish tenant DB context before loading job resources.
- Recheck membership/resource ownership and feature entitlement before execution.
- Write structured logs containing job, center, payload version, origin, stage, attempt, and worker ID.
- Make all output keys use verified platform/center S3 prefixes.
- Migrate vocabulary job input/result IO from local paths to private S3, with temporary version 1 fallback.
- Keep stable PM2 names:

```text
funchinese-production-worker
funchinese-exam-worker
funchinese-study-reminder-worker
```

- Do not create permanent `funchinese-v2-*worker` duplicates.

### Application development

- Tenant-scope vocabulary import preview/status/events/result/confirm routes.
- Tenant-scope exam CRUD, assets, revisions, questions, audio cues, preview, publication, and attempts.
- Protect Deepgram callback by job credential plus job/resource tenant resolution.
- Scope live database context used by chatbot/AI to the active center.
- Apply transactional feature/usage limits to `AI_QUESTIONS`, `HSK_EXAMS`, `STT`, and `CHATBOT`.
- Define disabled-feature behavior for queued jobs: cancel before costly execution by default, while allowing explicitly documented completion-only stages.

### Deployment order

1. Apply nullable job fields and indexes.
2. Backfill and reconcile all queued/running/waiting jobs.
3. Deploy compatible shared workers before enabling V2 enqueueing.
4. Submit and complete V1 canary jobs for each worker type.
5. Enable one V2 job type at a time.
6. Run recovery, retry, callback, SSE, and cross-center tests.
7. Make new-job tenant fields mandatory at application validation; database `NOT NULL` may follow after all producers are compatible.

### Tests

- Two worker instances never claim the same job.
- Version 1 V1 job and version 2 V2 job both complete through the same worker.
- Job cannot access a resource with a different center ID.
- Worker restart recovers leases and does not duplicate external calls or outputs.
- Vocabulary import succeeds without shared local files.
- Deepgram callback cannot mutate an unrelated job.
- Feature disablement blocks enqueue and follows documented queued-job policy.
- Reminder links point to `/` for V1 and `/v2` for V2.

### Exit criteria

- Shared workers pass legacy and tenant-aware canaries.
- Pilot center can import vocabulary, build/run an exam, and use enabled AI features.
- Worker health/queue depth is visible to superadmin without exposing private payloads.

## 11. MVP 8 — Isolation Hardening and Pilot Go-Live

### Outcome

One controlled real center can operate on V2 with production monitoring, backup, incident, and rollback procedures while V1 remains live.

### Migration and database hardening

- Make tenant ownership columns `NOT NULL` only where all rows and all active writers are compatible.
- Add validated foreign keys and composite indexes identified by production-like query plans.
- Enable and force reviewed RLS policies for tenant-owned tables where the runtime model supports it.
- Confirm V1 role can access only Legacy Center plus intended platform-shared content.
- Confirm V2 app roles use explicit transaction-local center context.
- Confirm worker role can claim jobs but job execution accesses only the claimed center.
- Keep migration credentials out of every application and worker process.
- Do not remove legacy columns, defaults, enums, or unique constraints yet.

### Development scope

- Complete automated tenant matrix across all API routes.
- Add rate limits and transactional feature-usage counters.
- Add audit viewer filters by center, actor, action, and date.
- Add operational views for application health, worker heartbeat, queue depth/age, retries, failures, and S3 errors.
- Add structured request correlation IDs from API enqueue through worker completion.
- Add safe support tooling with explicit impersonation prohibition or audited time-bound access.
- Add data export and center suspension behavior.
- Review logs/errors to ensure private content, passwords, signed URLs, and provider secrets are not exposed.
- Write runbooks for migration, rollback, worker rollback, stuck jobs, center suspension, compromised account, and S3 cleanup.

### Security and resilience verification

- Enumerate all API routes and prove auth, membership, permission, feature, and ownership coverage.
- Run Center A/Center B IDOR tests for list, read, write, delete, upload, presign, SSE, callback, and worker operations.
- Test session coexistence, membership revocation, center suspension, and superadmin separation.
- Test database backup restore on a disposable target and reconcile row/object counts.
- Test V2 web rollback without stopping V1/shared workers.
- Test shared worker rollback to a release supporting every queued payload version.
- Test nginx timeouts, upload size, buffering, caching, and callback routing.
- Run load tests around login, class lists, submissions, progress writes, queue claim, and SSE reconnect.

### Pilot rollout

1. Freeze schema changes unrelated to the pilot window.
2. Verify backup and rollback checkpoints.
3. Onboard one real center with explicit limits and only required features.
4. Start with owner/admin accounts, then teachers, then a small student cohort.
5. Monitor V1 errors and traffic separately from V2.
6. Review tenant audit logs and queue health daily during the pilot.
7. Expand users/features only after a stable observation window.

### Exit criteria

- No critical/high tenant isolation findings remain.
- Backup and rollback drills have succeeded.
- V1 metrics show no regression attributable to V2.
- Pilot center completes the agreed operational and learning workflows.
- Product owner approves expansion beyond the pilot.

## 12. Migration Inventory and Ordering

| Order | Logical migration | Main change | Destructive? |
| --- | --- | --- | --- |
| 1 | `saas_tenant_foundation` | Center, membership, platform role, session context, audit | No |
| 2 | `saas_center_entitlements` | Feature definitions, center features/settings | No |
| 3 | `saas_center_classes` | Class ownership and multi-teacher staff | No |
| 4 | `saas_assignments_notifications` | Assignment/notification/feedback ownership | No |
| 5 | `saas_content_ownership` | Shared versus center-private content roots | No |
| 6 | `saas_center_learning_progress` | New membership-scoped V2 progress tables | No |
| 7 | `saas_worker_job_compatibility` | Tenant/version/origin job fields and S3 job keys | No |
| 8 | `saas_tenant_constraints_and_policies` | Validated constraints, indexes, reviewed policies | No drops |

Actual Prisma migration folder names receive timestamps when implemented. Each schema migration has a separate idempotent backfill/reconciliation script when existing rows are affected.

## 13. Feature Release Order

| MVP | Features allowed for pilot center |
| --- | --- |
| MVP 0–1 | None; platform and tenant foundation only |
| MVP 2 | Superadmin center/settings/entitlement administration |
| MVP 3 | Accounts, memberships, classes, schedules |
| MVP 4 | Assignments, notifications, feedback, private submission media |
| MVP 5 | Courses, vocabulary, content/question authoring |
| MVP 6 | Student learning, flashcards, quizzes, gamification, Hanzi writing |
| MVP 7 | Exams, vocabulary imports, STT, AI questions, chatbot, reminders |
| MVP 8 | Controlled production pilot and gradual expansion |

Features are enabled per center only after the owning MVP passes its exit criteria. A route existing in the repository does not mean the feature is safe to enable for a non-legacy center.

## 14. Deferred Until After V1 Retirement

The following are explicitly outside the parallel-running MVPs:

- removing `User.role`, `Class.teacherId`, legacy progress tables, or compatibility defaults;
- dropping version 1 worker handlers or legacy vocabulary filesystem fallback before queues are drained;
- consolidating V1 and V2 application builds;
- moving V2 from `/v2` to `/`;
- destructive renames or column/type replacements;
- cross-center content marketplace/sharing beyond platform-shared content;
- billing/payment automation unless separately planned;
- database restore as a normal V2 rollback mechanism.

These require a separate cutover plan with traffic migration, queue drain, data reconciliation, rollback window, and explicit product-owner approval.

## 15. Recommended Pull Request Breakdown

Each row is intended to be independently reviewable. Schema PRs include only additive migration, generation, backfill dry-run, and compatibility tests; feature PRs follow only after their schema PR is deployed safely.

| Sequence | MVP | Pull request / delivery unit | Depends on |
| --- | --- | --- | --- |
| 0A | 0 | Create V2 branch/worktree, build-time base path, port, health endpoint | None |
| 0B | 0 | URL helper and raw path migration across auth, API calls, assets, PWA, Firebase, callbacks | 0A |
| 0C | 0 | V2 Auth.js cookie isolation, PM2 definition, nginx `/v2`, smoke/rollback script | 0B |
| 1A | 1 | Tenant foundation Prisma models and additive SQL migration | 0C |
| 1B | 1 | Legacy Center backfill/reconciliation and explicit superadmin grant command | 1A |
| 1C | 1 | Center context, platform auth, permission engine, audit service | 1B |
| 1D | 1 | Active-center selector, session integration, representative DB isolation tests | 1C |
| 2A | 2 | Feature/settings schema, seed catalog, Legacy Center entitlement backfill | 1D |
| 2B | 2 | Feature/limit services and superadmin center/owner APIs | 2A |
| 2C | 2 | Superadmin UI for centers, owners, features, limits, settings, and audit | 2B |
| 3A | 3 | Class ownership/ClassStaff schema and Legacy Center class backfill | 2C |
| 3B | 3 | Center membership/account APIs and protection of global identity actions | 3A |
| 3C | 3 | Tenant-scoped class/member/ClassStaff APIs and UI | 3B |
| 3D | 3 | Tenant-scoped schedules, exceptions, class lessons, supplementary courses, join flow | 3C |
| 3E | 3 | Class-family DB policies, raw SQL audit, two-center isolation suite | 3D |
| 4A | 4 | Assignment/notification/feedback ownership and XP-event migration/backfill | 3E |
| 4B | 4 | Assignment, assignee, submission, grading services/APIs with tenant scope | 4A |
| 4C | 4 | Center S3 key builder, ownership-checked upload/presign/delete | 4A |
| 4D | 4 | Assignment/student UI, center notifications/feedback, end-to-end loop | 4B, 4C |
| 5A | 5 | Content ownership/visibility schema, classification backfill, orphan report | 4D |
| 5B | 5 | Platform/shared/private content policy and repository layer | 5A |
| 5C | 5 | Tenant-scope course/chapter/lesson/vocabulary/question editors | 5B |
| 5D | 5 | Copy-to-center transaction, media ownership, class content selection | 5C |
| 5E | 5 | Content DB policies and cross-center read/write isolation suite | 5D |
| 6A | 6 | Membership-scoped progress/stat/XP/quiz/badge schema | 5E |
| 6B | 6 | Optional Legacy Center progress copy and reconciliation | 6A |
| 6C | 6 | Progress/XP repository, XP-event projector, lesson/dashboard integration | 6A |
| 6D | 6 | Flashcard, quiz, practice, streak, badge, leaderboard integration | 6C |
| 6E | 6 | Student UI and two-center progress isolation suite | 6D |
| 7A | 7 | Versioned tenant-aware job schema and active-job backfill | 6E |
| 7B | 7 | Shared vocabulary worker S3 IO plus version 1 compatibility | 7A |
| 7C | 7 | Shared exam worker tenant/payload/callback compatibility | 7A |
| 7D | 7 | Shared reminder worker tenant/origin/feature compatibility | 7A |
| 7E | 7 | Tenant-scoped exam/import/AI/STT/chatbot APIs and UI | 7B, 7C, 7D |
| 7F | 7 | V1/V2 canaries, recovery/retry/SSE/callback isolation suite | 7E |
| 8A | 8 | Final constraints, indexes, DB roles, reviewed RLS/policies | 7F |
| 8B | 8 | Full route authorization matrix, rate/usage limits, security review | 8A |
| 8C | 8 | Monitoring, audit/operations UI, correlation IDs, incident runbooks | 8B |
| 8D | 8 | Backup restore drill, rollback drill, load test, controlled pilot | 8C |
