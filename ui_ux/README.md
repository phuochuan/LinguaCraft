# LinguaCraft UI prototype

Entry point: `main.html`. Shared presentation: `linguacraft.css`. Existing shell: `linguacraft.js`. Business workflows: `linguacraft-business.js`.

From the repository root:

```powershell
python -m http.server 18741 --bind 127.0.0.1 --directory ui_ux
```

Open http://127.0.0.1:18741/main.html. The prototype runs independently of Next.js and does not need database credentials. Browser demo state is not production data or a security boundary.

Open `main.html#platform` to enter your Platform Admin preview directly. Portal selection survives reload through the URL fragment. Opening `main.html` directly from disk also works.

## Working with the UI agent

Follow `ui_ux/AGENTS.md`: work directly, load only relevant source files, and innovate the existing FunChinese UI. The installed UI UX Pro Max skill is optional; do not invoke it or sub-agents unless requested again.

Example request:

> Cải thiện bản xem trước ui_ux/main.html theo ui_ux/AGENTS.md. Dựa trên UI FunChinese hiện có trong src/, bổ sung luồng multi-tenant theo docs/MULTITENANT_OVERVIEW.txt. Chỉ sửa bản mẫu HTML/CSS/JS, không thay đổi ứng dụng đang chạy.

The preview includes tenant management, student learning, public website, and platform views. It implements browser-local workflows from sections 16–30 of `docs/MULTITENANT_OVERVIEW.txt` while retaining FunChinese's admin/student shells.

## Try a complete teaching loop

1. In the initial Organization workspace, open **Thành viên & quyền** and invite a student. On **Lời mời**, try expire/resend/accept. Acceptance creates an active membership, not a class enrollment.
2. Open **Lớp học → Quản lý lớp → Ghi danh** and choose the new student.
3. Open **Bài tập → Giao bài tập**, select that class and set a deadline/attempt limit.
4. Use **Xem bằng tài khoản demo** above the page to select the student. Open **Bài tập**, write and submit an answer.
5. Switch back to the owner or assigned teacher. Grade the submission, request a resubmission, or revise a score with a reason. History is retained. For this demo, a final score of at least 5/10 awards 50 workspace XP once per submission; this threshold is an illustrative policy, not an approved production rule.

## Other business scenarios

- **Your Platform Admin:** choose **Quản trị nền tảng** from the top portal selector. This is the separate owner-of-LinguaCraft view for all Organization and Personal Centres, with its own sidebar, centre search/type/status filters, create-centre form, owner contact, SaaS plan/contract controls, operating status and platform audit. Creating a centre keeps the platform view open and initializes an empty centre. Upgrading Personal Centre to Organization retains its ID, owner, data and plan. This preview selector simulates the platform role; production requires separate authenticated platform authorization.

- **Teacher scope:** select Trần Minh Khang to see only assigned classes. Owner can reassign a class; the teacher's visible classes change accordingly.
- **Enrollment:** learner counts come from enrollment records; withdrawing retains old submissions/results. Closing a class blocks new enrollment and reopening checks active-class quota.
- **Content:** use a platform catalog sample to create a private draft; add chapter lessons and publish. Revision increases without resetting existing progress.
- **Billing:** owner can simulate active/trial/past-due/read-only states and recover access. Downgrade preserves data and blocks additional seats/classes when over quota. Prices, quotas and immediate plan changes are demo assumptions. Storage usage is not measured.
- **Tuition:** create charges, record partial payments using unique references, and apply reasoned credits. SaaS history and student tuition remain separate. Excess payment/refunds and tax invoices are outside this prototype.
- **Schedule:** attendance, session status and chargeability are separate fields. Canceling requires a reason and does not create a payment.
- **Public website:** publish from Branding, submit a local consultation, and mark it contacted in the lead inbox.
- **AI:** create a simulated queued job, complete/fail it and inspect reserved/consumed/released quota. No AI provider is called; generated text is a fixed sample awaiting teacher review.
- **Independent learning:** self-study state is stored separately and never increases a class leaderboard.

State uses the existing versioned localStorage namespace with additive business-data initialization; prior demo workspaces are retained. Viewer selection is per workspace. The preview's actor selector is a testing control, not authentication. Browser-side permission/tenant guards do not provide production isolation. Quiz/flashcard are small examples and writing is a layout preview.

## Verification for this update

- `node --check` passed for both JavaScript files.
- Browser flows passed for the complete invitation/enrollment/submission/regrading loop, assigned-teacher scope, quota/downgrade/read-only behavior, tuition allocation and duplicates, AI reservations, attendance, content revisions, website leads, per-workspace persistence and independent learning.
- Platform browser flows passed for creating both centre types, filtering, upgrading Personal to Organization, changing plan/operating/contract statuses with an audit reason, suspension/recovery and reload.
- Checked 14 centre-management pages and 4 platform pages at 375, 768, 1024 and 1440px. Automated accessibility scans found no violations in the checked pages; representative desktop/mobile screenshots were inspected.
- Root `npm run lint` could not execute because ESLint dependencies are not installed. This update changes standalone preview assets and documentation; no Next.js production build or deployment is required for opening the preview.

## Codebase findings

| Existing implementation | Evidence | Multi-tenant work still needed |
| --- | --- | --- |
| Next.js 16.2.1 and API routes | `package.json`, `src/app/api/` | Reuse the existing backend; NestJS in the overview is a proposal |
| Global teacher/student identity | `src/auth.ts`, `prisma/schema.prisma` | Tenant membership and workspace-specific roles |
| Courses, chapters, lessons, classes | `prisma/schema.prisma` | Tenant ownership and scoped relations |
| Class listing filtered by name/status | `src/app/api/admin/classes/route.ts` | Enforce tenant/resource scope on the server |
| Flashcard, exams, TTS, XP | `src/lib/flashcard.ts`, `src/lib/exam/`, `src/lib/tts.ts`, `src/lib/xp.ts` | Distinguish shared catalog, private content, and learner progress |
| S3 media and database job workers | `src/lib/media-storage.ts`, `scripts/exam-worker.ts` | Tenant-aware keys, authorization, job payloads, and processing |

The inspected schema has no Tenant, Membership, Plan, Subscription, or `tenantId`. Keep global user identity and independent legacy learning. SaaS subscription payments and student tuition are separate business flows.

## Production migration sequence

1. Add Tenant, Membership, permission, plan, entitlement, and audit foundations.
2. Resolve active membership and resource scope on every server request.
3. Add ownership fields using expand-first migrations; reconcile legacy records before enforcing constraints.
4. Scope queries, related writes, media, jobs, notifications, chatbot context, and exports.
5. Test cross-tenant reads/writes, concurrent quota checks, migration, and rollback before rollout.

See `docs/SAAS_MVP_PLAN.md` for existing migration principles. The HTML prototype does not execute migrations, send invitations, process payments, or establish production isolation.
