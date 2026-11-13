# FunChinese SaaS V2 Plan

Status: Proposed  
Last updated: 2026-11-13
Target branch: `feat/saas-v2`

## 1. Objective

Convert FunChinese from the current single-tenant application into a multi-tenant SaaS platform while keeping the existing production application online and unchanged.

The SaaS version will initially run in parallel at:

```text
https://funchinese.io.vn/v2
```

The platform will support:

- platform-level super administrators;
- multiple learning centers;
- multiple owners, administrators, teachers, and students per center;
- centrally managed feature entitlements and limits for each center;
- strict isolation of center-owned data;
- platform-shared and center-private learning content;
- background workers that are independently deployable from the web applications and shared safely by V1 and V2.

## 2. Agreed Initial Decisions

The first implementation will use the following defaults:

- V1 remains available at `/` and continues using the existing production processes and database.
- V2 runs at `/v2` using a separate build and application process while sharing the production PostgreSQL database, S3 bucket, job queues, and compatible worker pool with V1.
- V1 and V2 use the same GitHub repository and codebase; V2 is not a separate project.
- V2 development happens on `feat/saas-v2`, while the currently operating V1 remains on `main`.
- At deployment time, each branch has its own checkout/worktree or immutable release artifact so both versions can run simultaneously.
- The live V1 checkout must never be switched from `main` to `feat/saas-v2` while V1 is serving production traffic.
- A user identity may belong to multiple centers through memberships.
- Center learning data and reporting are tenant-scoped to prevent cross-center data exposure.
- FunChinese HSK content may be shared from a platform catalog.
- Center-created content remains private to the owning center unless explicitly shared later.
- Feature entitlements and role permissions are separate controls.
- Workers communicate through PostgreSQL and private S3, not through a shared local filesystem.
- The current vocabulary, exam, and study-reminder workers are upgraded in place to process both legacy and tenant-aware jobs; permanent V2-specific worker duplicates are not required.
- Every new job includes `centerId`, `payloadVersion`, and enough application-origin information to produce the correct V1 or V2 callback and notification paths.
- Existing jobs are backfilled to the Legacy Center and remain compatible with the shared workers.
- PostgreSQL runtime roles, database policies, and tenant-aware worker claims prevent cross-center data access in the shared database.
- Existing S3 objects remain compatible; new V2 objects use platform or center-specific prefixes in the shared bucket.

## 3. Environment Topology

| Component | V1 production | SaaS V2 |
| --- | --- | --- |
| GitHub repository | `phanphuochuan/funchinese` | `phanphuochuan/funchinese` |
| Public path | `/` | `/v2` |
| Git branch | `main` | `feat/saas-v2` |
| Deployment checkout/worktree | `/root/funchinese-production` | `/root/funchinese-v2` |
| Application port | `3004` | `3005` |
| PostgreSQL database | `funchinese_production` | `funchinese_production` (shared) |
| Application process | `funchinese-production` | `funchinese-v2` |
| S3 bucket | Existing production bucket | Existing production bucket (shared) |
| Background workers | Existing shared worker pool | Existing shared worker pool |

V1 and V2 intentionally share the production database. This reduces synchronization and cutover complexity, but it creates a mandatory compatibility boundary: the current V1 APIs do not understand tenants and must never be allowed to see records belonging to new V2 centers.

Before the first non-legacy center is created, the shared database must enforce all of the following:

- all existing tenant-owned rows are assigned to a Legacy Center;
- schema migrations are additive and remain compatible with the running V1 code;
- destructive renames, drops, and type changes are deferred until V1 is retired;
- V1 uses a restricted PostgreSQL runtime role whose visibility and write defaults are fixed to the Legacy Center;
- V2 uses a separate restricted runtime role and explicit tenant-aware application queries;
- migration credentials are separate from both runtime roles;
- PostgreSQL row-level policies or an equivalent database-enforced boundary prevent V1 from seeing non-legacy center rows;
- V1 writes receive the Legacy Center automatically through a database-safe default or trigger;
- V2 writes always provide an explicit `centerId`;
- direct SQL and Prisma queries are covered by the same isolation rules.

If database-level V1 isolation is not ready, onboarding a second center is blocked. UI filtering alone is not sufficient.

The existing S3 bucket is also shared. Existing legacy object keys remain readable for backward compatibility. New writes use isolated namespaces:

```text
v2/platform/...
v2/centers/{centerId}/...
```

The application must authorize database ownership before generating a presigned URL. Knowing an object key must not be enough to obtain another center's media. Cleanup jobs must only delete keys inside the verified platform or center prefix they own.

The two deployment directories are two checked-out branches of the same repository, not independent projects:

```text
GitHub: phanphuochuan/funchinese
├── main
│   └── /root/funchinese-production -> port 3004 -> /
└── feat/saas-v2
    └── /root/funchinese-v2 -> port 3005 -> /v2
```

A Git branch cannot run by itself, and one mutable working tree cannot have two branches checked out at the same time. The separate V2 worktree or release artifact is therefore a runtime-isolation requirement. It prevents a V2 checkout, build, dependency install, or worker restart from changing the files used by V1.

The separate application worktrees do not imply duplicate workers. Shared workers should run from a dedicated compatible release artifact or an explicitly selected checkout and retain stable PM2 process names. Their deployment lifecycle is independent from both web processes.

## 4. Git And Release Workflow

1. Keep `/root/funchinese-production` checked out on `main` for the currently operating V1.
2. Create `feat/saas-v2` from the current `main` commit and push it to the same GitHub repository.
3. Create a second checkout/worktree for `feat/saas-v2`, initially planned at `/root/funchinese-v2`.
4. Develop, build, and deploy V2 only from the V2 worktree.
5. Keep `.next`, runtime job files, environment files, and uploads isolated per deployment.
6. Implement the plan as small, reviewable commits or pull requests on `feat/saas-v2`.
7. Build and test V2 without switching the V1 checkout or restarting any V1 process.
8. Merge to `main` only after V2 is ready to replace or become the primary application.

Switching `/root/funchinese-production` directly to `feat/saas-v2` is not part of the deployment workflow because it would leave the V1 process dependent on files from the wrong branch after a restart.

Production deployments must continue to follow `docs/DEVELOPMENT_AGENT.md`. V1 and V2 must always be addressed by explicit PM2 process names.

## 5. `/v2` Application Routing

V2 will set the Next.js build-time base path:

```ts
const nextConfig = {
  basePath: "/v2",
};
```

`basePath` is embedded in client bundles at build time, so V1 and V2 require separate builds.

Next.js automatically applies the base path to `next/link` and router navigation. It does not automatically prefix every raw URL used by the application. V2 must introduce centralized URL helpers, for example:

```ts
appPath("/home/student"); // /v2/home/student
apiPath("/api/classes");  // /v2/api/classes
```

The migration must cover:

- client-side `fetch("/api/...")` calls;
- `window.location` assignments;
- server redirects created with `new URL()`;
- public images passed to `next/image`;
- PWA manifest paths and icons;
- Firebase service-worker registration and notification links;
- notification links stored in PostgreSQL;
- Deepgram callback URLs;
- local legacy media URLs;
- any absolute application URL in tests and documentation.

V2 authentication must use a V2-aware URL and separate cookie names/path so V1 and V2 sessions cannot overwrite each other:

```text
AUTH_URL=https://funchinese.io.vn/v2/api/auth
cookie path=/v2
```

Auth.js URL and `basePath` configuration must follow the installed package behavior and avoid defining contradictory base paths.

## 6. Nginx Routing

Nginx will preserve the `/v2` prefix when proxying to the V2 Next.js process on port `3005`.

Required behavior:

- `/` continues proxying to V1 on `3004`;
- `/v2` redirects to `/v2/`;
- `/v2/` proxies to V2 without stripping the prefix;
- V2 upload endpoints keep their required body-size limits;
- V2 STT/import endpoints keep their long timeouts;
- V2 SSE endpoints disable buffering and caching;
- `/v2/api/webhooks/deepgram/exam-stt` is publicly reachable with its existing callback authentication;
- V1 nginx locations remain unchanged.

A V2 health endpoint should be available before nginx is enabled:

```text
GET /v2/api/health
```

## 7. Tenant And Permission Model

Platform authority and center authority must be modeled separately.

### Platform roles

```text
SUPER_ADMIN
SUPPORT
```

### Center membership roles

```text
OWNER
ADMIN
TEACHER
STUDENT
```

Recommended foundation models:

```text
Center
CenterMembership
ClassStaff
FeatureDefinition
CenterFeature
AuditLog
```

`CenterMembership` is the source of truth for a user's role within a center. A global role on `User` must not be used to grant center permissions.

Multiple teachers per class will be supported through `ClassStaff`, with roles such as:

```text
LEAD_TEACHER
ASSISTANT_TEACHER
```

The existing `Class.teacherId` may remain temporarily during migration but must not remain the authorization boundary.

## 8. Tenant Data Ownership

Tenant ownership must be explicit for aggregate roots and tables frequently queried directly.

Initial tenant-owned areas include:

- centers and memberships;
- classes, class staff, schedules, sessions, and class members;
- assignments, assignees, submissions, and grading;
- center notifications and feedback;
- user login/session activity visible to a center;
- learning progress and reporting attributable to a center;
- center-owned courses, vocabulary, questions, AI questions, and exams;
- background jobs and usage records.

For tenant-owned resources, APIs must not perform an authorization-sensitive lookup using only a globally supplied ID.

Preferred access shape:

```ts
where: {
  id: resourceId,
  centerId: context.centerId,
}
```

When ownership is inherited through a parent, the query must include the parent center relationship. Cross-tenant resource requests should normally return `404` so the API does not reveal whether the foreign resource exists.

Database indexes and uniqueness constraints must include `centerId` where uniqueness is tenant-local.

## 9. Request Authorization Pipeline

Central server helpers will replace scattered checks for `role === "teacher"`:

```text
requirePlatformAdmin()
requireCenterContext()
requireCenterPermission(permission)
requireCenterFeature(feature)
```

Every protected request follows this pipeline:

```text
Authenticated session
  -> selected activeCenterId
  -> active CenterMembership
  -> role/permission check
  -> feature entitlement check
  -> center-scoped database query
```

Important rules:

- hiding a menu item is not authorization;
- every API and worker action enforces the same policy;
- membership is revalidated server-side;
- long-lived JWTs do not become the permanent source of truth for permissions or features;
- revoking membership or disabling a feature takes effect without requiring a new login;
- audit entries record security-sensitive mutations.

## 10. Content Ownership

Learning content will support two initial scopes:

```text
PLATFORM_SHARED
CENTER_PRIVATE
```

Platform-shared courses, vocabulary, question banks, and exams are managed by platform administrators. Centers may consume this catalog but cannot mutate the shared source.

Center administrators and authorized teachers may create center-private content. If a center needs to customize shared content, the initial implementation should clone it into center-private ownership rather than editing the shared record.

Likely fields on content roots:

```text
ownerCenterId String?
visibility PLATFORM_SHARED | CENTER_PRIVATE
createdByMembershipId String?
```

## 11. Feature Entitlements

Initial feature catalog:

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

`CenterFeature` should support:

```text
centerId
featureKey
enabled
config JSON
limits JSON
enabledAt
disabledAt
updatedById
```

Example limits:

```json
{
  "maxStudents": 500,
  "maxTeachers": 20,
  "aiRequestsPerMonth": 3000
}
```

Feature enforcement happens at three levels:

1. Navigation and page availability.
2. API operations and resource access.
3. Worker enqueue and execution.

Permissions and features remain separate. A center may have `ASSIGNMENTS` enabled while only its owners, administrators, and teachers have permission to create assignments.

## 12. Superadmin Portal

The V2 superadmin portal will live under:

```text
/v2/superadmin
```

Initial capabilities:

- create, update, suspend, and reactivate centers;
- assign or remove center owners;
- inspect membership counts;
- enable or disable features;
- configure feature limits;
- inspect worker health and queue depth;
- inspect tenant-aware audit logs;
- view platform-level operational summaries without exposing unnecessary private learning content.

Center administrators will remain under `/v2/admin` and must never inherit platform superadmin access.

## 13. Shared Worker Architecture

V1 and V2 enqueue jobs into the same PostgreSQL-backed job system and use one shared pool for each worker type:

```text
V1 web (/ on port 3004) ─┐
                         ├── PostgreSQL job queues ── shared worker pool ── shared S3
V2 web (/v2 on port 3005)┘
```

Initial stable process topology:

```text
funchinese-production-worker
funchinese-exam-worker
funchinese-study-reminder-worker
```

Workers are shared between application versions but remain operationally independent: each worker type can be deployed, restarted, stopped, or scaled without restarting either web application or another worker type. Permanent `funchinese-v2-*worker` duplicates are not part of the initial architecture.

Each shared worker must:

- run as its own PM2 process;
- be restartable without restarting the web application;
- connect to the shared database using a restricted worker role that can access queued work but cannot bypass tenant ownership rules;
- claim both legacy and tenant-aware jobs using a backward-compatible handler;
- accept a stable worker ID and configurable concurrency;
- claim jobs atomically;
- support retry with bounded exponential backoff;
- use leases/heartbeats for long-running work;
- be idempotent across restarts;
- include `centerId`, `jobId`, and `workerId` in structured logs;
- expose enough database state for superadmin health reporting;
- shut down gracefully on `SIGINT` or `SIGTERM`.

Every asynchronous job should carry this compatibility envelope:

```text
centerId       Legacy Center for V1 jobs; explicit center for V2 jobs
payloadVersion Handler contract version; existing jobs default to version 1
originApp      V1 or V2, used only where callbacks, redirects, or links differ
```

`originApp` is not a tenant-security boundary. Tenant authorization always derives from `centerId`, resource ownership, membership, and feature entitlement. Queue claims continue using atomic row locking; separate permanent V1/V2 queue namespaces are unnecessary when handlers are backward compatible. A temporary rollout or canary scope may be used during migration, then removed after compatibility is verified.

The upgrade order is mandatory:

1. Add nullable compatibility fields and backfill current jobs to the Legacy Center.
2. Deploy shared workers that understand both version 1 and tenant-aware payloads.
3. Verify legacy V1 jobs through every worker type.
4. Enable V2 job enqueueing only after the compatible workers are healthy.
5. Make tenant fields required only after backfill and compatibility checks succeed.

Feature entitlement is checked when a V2 job is enqueued and rechecked immediately before execution. The behavior for a queued job whose feature is later disabled must be defined per feature and recorded in the job audit trail.

### Exam worker

The existing exam worker already has a useful foundation: PostgreSQL job rows, `FOR UPDATE SKIP LOCKED`, leases, heartbeats, retry, and stale-job recovery. The shared version will add tenant ownership, payload-version compatibility, entitlement checks, metrics, and origin-aware callback paths without duplicating the processing pipeline.

### Vocabulary import worker

The existing vocabulary import workflow stores input PDFs and result JSON in `process.cwd()/data/vocabulary-import-jobs`. This couples the app and worker to the same filesystem.

The shared workflow will move vocabulary job input and output to private S3 object keys. The database stores object keys and job state. Legacy filesystem jobs remain readable during a bounded compatibility period. This allows the worker to run in another process, container, or host without sharing a web checkout filesystem.

### Study reminder worker

The reminder worker will become tenant-aware and check both center membership and the relevant feature entitlement. Notification links and Firebase targets are derived from `originApp`, so V1 links remain rooted at `/` and V2 links remain under `/v2`. Its atomic claim behavior must remain safe when multiple reminder-worker instances are running.

## 14. Reuse Strategy

SaaS V2 is an additive tenant-aware evolution of the existing product, not a rewrite. The implementation should retain tested business behavior and introduce tenant context at authorization, persistence, storage, and background-job boundaries.

### UI reuse decision

The existing V1 admin and student UI is the canonical presentation layer for equivalent V2 workflows. V2 must not create a parallel copy of a page merely because the request is tenant-aware. The default implementation sequence for an existing workflow is:

1. keep the current visual structure, interaction states, form behavior, and responsive styling;
2. extract reusable presentation from the existing route only when the route currently mixes UI with data access;
3. keep App Router pages thin and compose the shared presentation with an application-aware data/action adapter;
4. make links, client API calls, assets, callbacks, and logout behavior use the centralized application-path helpers;
5. enforce center context, membership, permission, entitlement, and ownership on the server before returning data or accepting a mutation.

The V2 build uses the same App Router route tree with the build-time `/v2` base path. Do not create a mirrored `src/app/v2/**` page tree. For example, the canonical `/admin/classes` route is served as `/admin/classes` by V1 and `/v2/admin/classes` by the V2 build. Route modules must not import another route's `page.tsx`; reusable presentation belongs under a feature or component module.

Recommended shape for a reused feature:

```text
src/features/assignments/
  contracts.ts
  AssignmentListView.tsx       shared presentation and interaction states
  assignment-client.ts         application-path-aware browser calls
  assignment-repository.ts     server-side tenant-aware data access

src/app/admin/assignments/page.tsx
  thin route composition
```

The exact folder names may follow nearby conventions, but the boundary is required: presentation does not decide tenant ownership, and repositories/services do not duplicate presentation.

New presentation is justified only when the product workflow does not exist in V1 or materially differs in V2. Initial examples are the active-center selector, membership/role management, multiple class staff, center feature and limit management, platform audit views, and the superadmin portal. Even these screens reuse existing UI primitives, theme tokens, tables, dialogs, form controls, loading states, and error patterns.

### Reuse with little or no change

- flashcard scheduling and review-state calculations;
- personalized quiz selection and answer normalization;
- course access and lesson-lock calculations;
- class leaderboard sorting, ranking, and privacy helpers;
- date-only helpers and other pure utilities;
- exam contracts, parsing, answer validation, scoring, and transformation logic;
- vocabulary PDF parsing, validation, refinement, and error types;
- static AI-knowledge retrieval and generated documentation index;
- shared UI primitives, theme tokens, presentational components, interaction states, and focused regression tests for pure domain behavior.

### Reuse behind tenant-aware adapters

- Auth.js credential verification, password hashing, session creation, and login-session tracking;
- Prisma client lifecycle and the existing business schema;
- class, schedule, assignment, submission, grading, course, vocabulary, question, exam, notification, feedback, and account workflows;
- S3 upload/download, presigned URL, media resolution, TTS, and content-addressed caching;
- XP thresholds and reward calculations;
- AI provider calls and static document retrieval;
- Firebase client/admin integration;
- nginx TLS, proxy, timeout, upload, webhook, and SSE patterns;
- existing exam, vocabulary-import, and reminder worker processing pipelines.

These components retain their core implementation but receive explicit `centerId`, membership, permission, feature, storage-prefix, and application-base-path context where applicable.

For UI workflows in this category, reuse means reusing the existing view and changing the boundary behind it. It does not mean letting V2 call an unscoped V1 API. Existing client pages that combine JSX, hard-coded `fetch("/api/...")`, and navigation should be split incrementally when their owning MVP is implemented; a broad UI rewrite is not a prerequisite.

### Replace or refactor before multi-center access

- global `student`/`teacher` role checks as the center authorization boundary;
- repeated `requireTeacher` route checks in place of centralized platform and center permissions;
- Prisma and raw SQL queries that read or mutate tenant-owned data without center scope;
- `Class.teacherId` as the only class-staff authorization relationship;
- global singleton settings for center-owned settings and themes;
- static admin navigation that ignores permissions and feature entitlements;
- hard-coded root paths such as `/api`, `/admin`, callback, PWA, and notification URLs;
- generic S3 signing or deletion without verified database ownership and allowed key prefix;
- vocabulary-import files that require a shared local filesystem;
- global account, session, feedback, notification, progress, and reporting aggregates where center ownership is required.

Existing Prisma migrations remain immutable history. SaaS support is introduced through additive migrations, backfills, compatibility defaults, and later cleanup migrations after V1 retirement.

### UI reuse acceptance criteria

- Equivalent V1 and V2 workflows use one canonical presentational implementation rather than copied page JSX.
- V1 retains its current routes, behavior, and visual states after presentation extraction.
- V2 links, API calls, assets, logout, callbacks, and notification targets remain under `/v2` where applicable.
- Navigation is generated from the active membership's permissions and center entitlements; hiding an item never replaces API authorization.
- A shared UI rendered for Center A cannot obtain, submit, or infer Center B data, including when a foreign ID is supplied manually.
- V2-specific additions are passed as explicit capabilities, props, or composed subcomponents instead of forking the entire legacy view.

## 15. Implementation Slices

The implementation slices below are summarized milestones. The dev-ready scope, schema changes, backfills, compatibility rules, verification, rollout, and exit criteria for each milestone are maintained in [SAAS_MVP_PLAN.md](./SAAS_MVP_PLAN.md).

| Slice | Scope | Acceptance criteria |
| --- | --- | --- |
| 1 | Create `feat/saas-v2` in the same repository, create its deployment worktree, configure port `3005`, base path, and nginx skeleton | `main` remains deployed and available as V1; V2 health works directly and through `/v2` |
| 2 | URL helpers, Auth.js URL/cookies, PWA, Firebase, notification links, and Deepgram callbacks | No V2 browser or callback request is sent to a V1 route |
| 3 | Additive shared-database migration, `Center`, memberships, platform roles, Legacy Center, restricted runtime roles, and backfill | Existing V1 data remains operational and every tenant-owned record is attributable to the Legacy Center |
| 4 | Tenant context, permission helpers, active-center selection, and audit foundation | Automated tests prove Center A cannot read or mutate Center B |
| 5 | Scope accounts, classes, schedules, assignments, submissions, and grading | Core center administration works end to end with multiple admins and teachers |
| 6 | Platform-shared and center-private courses, vocabulary, questions, AI questions, and exams | Centers can consume shared content without modifying it and manage private content |
| 7 | Feature catalog, center entitlements, limits, and UI/API enforcement | Disabling a feature blocks navigation, API use, and new jobs |
| 8 | Superadmin portal | Platform administrators can manage centers, owners, features, limits, and audit history |
| 9 | Upgrade the shared workers for tenant-aware versioned jobs and move vocabulary job files to the shared private S3 bucket | One compatible worker pool processes V1 and V2 jobs safely and each worker type can stop, restart, and scale without either web app or another worker type |
| 10 | Isolation suite, pilot migration, backup, monitoring, and rollback runbook | V2 is ready for a limited real-center pilot |

Each slice should be independently reviewable and must include schema/API/UI documentation updates where applicable.

## 16. Verification Requirements

### Tenant isolation

- A Center A administrator cannot list, open, update, or delete a Center B resource.
- Foreign resource IDs return `404` where appropriate.
- A teacher cannot self-promote or grant themselves new permissions.
- A center administrator cannot access `/superadmin`.
- Account search, session activity, notifications, feedback, and analytics are center-scoped.

### Feature enforcement

- Disabled features disappear from center navigation.
- Direct API calls for disabled features are rejected.
- A disabled feature cannot enqueue a new job.
- Queued-job behavior after a feature is disabled is documented and tested.
- Limits are enforced transactionally to avoid concurrency bypass.

### `/v2` path isolation

- V1 and V2 sessions can coexist in the same browser.
- No V2 `fetch` targets root `/api`.
- Images, manifest icons, PWA start URLs, push links, and logout redirects stay under `/v2`.
- Deepgram callbacks reach the V2 webhook.
- SSE works with nginx buffering disabled.

### Workers

- Two workers do not claim the same job.
- Shared workers successfully process both existing V1 jobs and tenant-aware V2 jobs.
- Version 1 payloads remain supported while V1 is online.
- A job can access only resources owned by its `centerId` or explicitly platform-shared resources.
- Links, callbacks, and notifications resolve to the correct V1 or V2 application path.
- A terminated worker's leased job is recovered.
- Retries are bounded and observable.
- Job execution is idempotent.
- Stopping one worker does not affect the app or other worker types.
- Vocabulary import succeeds without shared local job files.

### Database and storage

- Every migration is rehearsed against a recent disposable clone before it is applied to the shared production database.
- Additive migrations preserve V1 reads and writes throughout the parallel-running period.
- V1 runtime credentials cannot read or mutate a non-legacy center row.
- V1 writes automatically receive the Legacy Center without requiring tenant-aware V1 request code.
- V2 runtime credentials cannot bypass required tenant ownership checks.
- Migration credentials are not used by application or worker processes.
- Backfill counts are reconciled before constraints become non-null.
- New center media is stored under the expected tenant prefix.
- Presigned URLs do not permit cross-tenant object discovery.
- Cleanup for one center cannot delete another center's objects from the shared bucket.

## 17. Deployment Sequence

1. Take and verify a backup of the shared production database before every migration batch.
2. Build V2 in `/root/funchinese-v2`.
3. Run lint, focused tests, Prisma validation/generation, and production build.
4. Rehearse the additive migration and backfill against a recent disposable database clone.
5. Verify V1 compatibility, Legacy Center defaults, database-role isolation, and versioned shared-worker job handling on the clone.
6. Apply the reviewed additive migration to `funchinese_production` using migration-only credentials.
7. Run V1 smoke tests before enabling any V2 process.
8. If worker compatibility changed, deploy and smoke-test only the affected shared worker process before V2 can enqueue its job type.
9. Start or restart only the V2 web PM2 process.
10. Verify the direct local port before changing nginx.
11. Validate nginx configuration.
12. Enable `/v2` routing.
13. Run health, authentication, tenant-isolation, upload, SSE, callback, and shared-worker smoke tests.
14. Save PM2 topology only after the V2 app and shared workers are confirmed healthy.

The V1 web process must not be restarted as an implicit part of a V2 deployment. Because workers are shared, a worker change is deployed separately and only after backward-compatibility tests prove that current V1 jobs remain operational.

## 18. Rollback Strategy

V2 rollback does not alter V1:

1. Disable or remove the `/v2` nginx location.
2. Stop only the V2 web PM2 process; do not stop shared workers that are still serving V1.
3. Disable V2 job enqueueing and allow already-claimed jobs to complete or cancel them through an explicit tenant-aware policy.
4. Keep V2 rows and center-prefixed S3 objects for investigation.
5. Leave additive schema objects in place so V1-compatible tables are not destructively rolled back.
6. Roll forward with a corrective migration instead of removing tenant columns or shared data.
7. Restore the shared database backup only after explicit review because doing so also rolls back V1 activity in the same data window.

Separate web process names and nginx routing allow the V2 application to be disabled without stopping V1 or the shared worker pool. A shared worker rollback must use a release that still understands every payload version already present in the queue. Because the database and S3 bucket are shared, database restore or object deletion is not part of a normal V2 rollback.

## 19. Pilot And Cutover

The first pilot should use one controlled center and a small number of accounts. New centers should not be exposed to V1.

Pilot exit criteria:

- no cross-tenant access in automated or manual tests;
- stable V2 authentication and cookies;
- successful worker recovery tests;
- feature toggles and limits verified;
- backup and rollback drill completed;
- operational dashboards identify center, job, process, and failure state;
- no unexpected V1 traffic from V2 clients.

Because V1 and V2 share the same database, S3 bucket, and compatible worker pool, the eventual cutover does not require a bulk user-data copy or a worker-job migration. It still requires a separate cutover plan for retiring V1 runtime roles, version 1 job payload support, legacy compatibility defaults, root-path routing, and temporary schema compatibility code.
