# FunChinese SaaS V2 Plan

Status: Proposed  
Last updated: 2026-09-12  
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
- independently deployable and scalable background workers.

## 2. Agreed Initial Decisions

The first implementation will use the following defaults:

- V1 remains available at `/` and continues using the existing production processes and database.
- V2 runs at `/v2` using a separate build, application process, and worker processes while sharing the production PostgreSQL database and S3 bucket with V1.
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
- PostgreSQL runtime roles, tenant filters, and queue namespaces prevent V1 from seeing or claiming V2 center data in the shared database.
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

## 13. Independent Worker Architecture

V2 process topology:

```text
funchinese-v2
funchinese-v2-vocabulary-worker
funchinese-v2-exam-worker
funchinese-v2-reminder-worker
```

Each worker must:

- run as its own PM2 process;
- be restartable without restarting the web application;
- connect to the shared database using a restricted V2 worker role;
- claim only jobs in the V2 queue namespace;
- accept a stable worker ID and configurable concurrency;
- claim jobs atomically;
- support retry with bounded exponential backoff;
- use leases/heartbeats for long-running work;
- be idempotent across restarts;
- include `centerId`, `jobId`, and `workerId` in structured logs;
- expose enough database state for superadmin health reporting;
- shut down gracefully on `SIGINT` or `SIGTERM`.

V1 and V2 workers must not compete for the same queue rows. Every asynchronous job must have an explicit runtime scope such as `V1` or `V2`, or V2 must use a separate queue table. Existing jobs are backfilled as `V1`; V2 APIs enqueue only `V2` jobs; every claim, retry, recovery, cleanup, and callback query enforces the same scope. This queue isolation must be deployed before starting any V2 worker against the shared database.

### Exam worker

The existing exam worker already has a useful foundation: PostgreSQL job rows, `FOR UPDATE SKIP LOCKED`, leases, heartbeats, retry, and stale-job recovery. V2 will add tenant ownership, entitlement checks, metrics, and V2 callback paths.

### Vocabulary import worker

The existing vocabulary import workflow stores input PDFs and result JSON in `process.cwd()/data/vocabulary-import-jobs`. This couples the app and worker to the same filesystem.

V2 will move vocabulary job input and output to private S3 object keys. The database stores object keys and job state. This allows the worker to run in another process, container, or host without a shared filesystem.

### Study reminder worker

The reminder worker will become tenant-aware and check both center membership and the relevant feature entitlement. Notification links and Firebase targets must use `/v2` paths. Its atomic claim behavior must remain safe when multiple reminder-worker instances are running.

## 14. Implementation Slices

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
| 9 | Independent V2 workers, V1/V2 queue isolation, and S3-backed vocabulary jobs in the shared bucket | Each worker claims only its runtime scope and can stop, restart, and scale without the app or another worker |
| 10 | Isolation suite, pilot migration, backup, monitoring, and rollback runbook | V2 is ready for a limited real-center pilot |

Each slice should be independently reviewable and must include schema/API/UI documentation updates where applicable.

## 15. Verification Requirements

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
- A V1 worker cannot see or claim a V2 job, and a V2 worker cannot claim a V1 job.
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

## 16. Deployment Sequence

1. Take and verify a backup of the shared production database before every migration batch.
2. Build V2 in `/root/funchinese-v2`.
3. Run lint, focused tests, Prisma validation/generation, and production build.
4. Rehearse the additive migration and backfill against a recent disposable database clone.
5. Verify V1 compatibility, Legacy Center defaults, database-role isolation, and V1/V2 queue scoping on the clone.
6. Apply the reviewed additive migration to `funchinese_production` using migration-only credentials.
7. Run V1 smoke tests before enabling any V2 process.
8. Start or restart only the affected V2 PM2 process.
9. Verify the direct local port before changing nginx.
10. Validate nginx configuration.
11. Enable `/v2` routing.
12. Run health, authentication, tenant-isolation, upload, SSE, callback, and worker smoke tests.
13. Save PM2 topology only after all V2 processes are confirmed healthy.

V1 processes must not be restarted as an implicit part of a V2 deployment.

## 17. Rollback Strategy

V2 rollback does not alter V1:

1. Disable or remove the `/v2` nginx location.
2. Stop only V2 PM2 processes.
3. Disable V2 job enqueueing and leave V2 queue rows unclaimed.
4. Keep V2 rows and center-prefixed S3 objects for investigation.
5. Leave additive schema objects in place so V1-compatible tables are not destructively rolled back.
6. Roll forward with a corrective migration instead of removing tenant columns or shared data.
7. Restore the shared database backup only after explicit review because doing so also rolls back V1 activity in the same data window.

Separate process names and nginx routing allow the V2 application to be disabled without stopping V1. Because the database and S3 bucket are shared, database restore or object deletion is not part of a normal V2 rollback.

## 18. Pilot And Cutover

The first pilot should use one controlled center and a small number of accounts. New centers should not be exposed to V1.

Pilot exit criteria:

- no cross-tenant access in automated or manual tests;
- stable V2 authentication and cookies;
- successful worker recovery tests;
- feature toggles and limits verified;
- backup and rollback drill completed;
- operational dashboards identify center, job, process, and failure state;
- no unexpected V1 traffic from V2 clients.

Because V1 and V2 share the same database, the eventual cutover does not require a bulk user-data copy. It still requires a separate cutover plan for retiring V1 runtime roles, V1 queue namespaces, legacy compatibility defaults, root-path routing, and temporary schema compatibility code.
