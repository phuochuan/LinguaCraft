# LinguaCraft Development Agent

This file is the operating brief for AI/dev agents working in this repository.

## Project Snapshot

- App: LinguaCraft, a multi-centre, multilingual teaching platform. The inherited HSK Chinese learning paths are legacy modules and are not yet tenant-scoped.
- Runtime: Next.js `16.2.1` App Router, React `19.2.4`, TypeScript.
- Data: Prisma `5.22.0` with PostgreSQL/Supabase.
- Auth: NextAuth v5 beta with Credentials provider backed by the `users` table.
- UI: Tailwind CSS v3, shadcn-style local components, Material Symbols, Lucide where already used.
- Audio/image/video submission mới được lưu trong private AWS S3; database lưu object key và API trả presigned URL. Local media chỉ còn đường đọc tương thích dữ liệu cũ; file job PDF tạm vẫn dùng filesystem.

## Non-Negotiable Rules

- Read the relevant Next.js guide in `node_modules/next/dist/docs/` before writing Next.js code. The installed Next docs are the source of truth.
- Preserve user/generated files. Do not delete, revert, or reformat unrelated dirty files, especially `public/uploads/**`, `public/audio/**`, `.env`, and generated media.
- Do not expose secrets from `.env`.
- Keep changes scoped to the requested feature or bug.
- Use `rg`/`rg --files` for code search.
- Use `apply_patch` for manual edits.
- Prefer existing patterns in `CLAUDE.md`, `docs/features/`, `src/components/ui/`, `src/lib/`, and nearby route/page files.

## Current Important Repo State

- `package.json` uses `next@16.2.1`. If older docs mention Next 15, treat them as stale and verify against `node_modules/next/dist/docs/`.
- `next.config.ts` currently enables `reactCompiler: true`, ignores TypeScript build errors, and ignores ESLint during builds.
- The worktree may contain many existing generated media changes. Do not include them in commits unless the task explicitly requires it.

## Architecture Patterns

- App Router pages live in `src/app/**/page.tsx`.
- API routes live in `src/app/api/**/route.ts`.
- Prisma singleton: `src/lib/prisma.ts`.
- Auth helpers: `src/auth.ts`.
- Student area: `src/app/home/student/**`.
- Teacher/admin area: `src/app/admin/**`.
- Feature docs: `docs/features/*.md`.

## Auth And API Rules

Every API route must check auth.

Student route pattern:

```ts
const session = await auth();
if (!session?.user?.id) {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

const dbUser = await prisma.user.findUnique({
  where: { id: session.user.id },
  select: { id: true },
});

if (!dbUser) {
  return NextResponse.json({ error: "User not found" }, { status: 404 });
}
```

Teacher/admin routes must also check role:

```ts
if (session?.user?.role !== "teacher") {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```

Use JSON error responses like:

```ts
return NextResponse.json({ error: "Human-readable message" }, { status: 400 });
```

## Development Commands

- Install dependencies only when needed: `npm install`
- Start dev server: `npm run dev`
- Lint: `npm run lint`
- Build: `npm run build`
- Prisma generate: `npx prisma generate`
- Prisma seed: `npx prisma db seed`
- PDF vocabulary parser tests: `npm run test:vocabulary-import`

No aggregate `test` script exists yet. Use the focused test scripts plus lint/build and manual/API checks.

## Verification Checklist

Before finishing a code task:

1. Run `npm run lint` unless the change is documentation-only.
2. Run `npm run build` for production-impacting changes.
3. After a successful build for code changes, deploy only to the explicitly requested environment using the environment map below. Never restart both environments implicitly.
4. If Prisma schema changed, run `npx prisma generate` and document migration/DB steps.
5. For UI changes, start `npm run dev` and inspect the affected pages when local inspection is needed.
6. For API changes, test success and auth/error paths.
7. Check `git status --short` and mention only files intentionally changed.

## Analysis / Design Agent Role

When using a separate analysis/design agent, its primary job is product improvement, not only code cleanup. It should:

1. Review the current feature against the relevant `docs/features/*.md` file and nearby implementation.
2. Compare the experience with modern language-learning products and common expectations for the same workflow.
3. Propose either:
   - an enhancement to an existing FunChinese feature, or
   - a new feature that fits the current product, data model, and user roles.
4. Break the proposal into small dev-ready slices with clear ownership, acceptance criteria, verification steps, and any required Next.js local docs.
5. Prefer changes that improve student learning loops, teacher/admin productivity, feedback quality, personalization, progress visibility, or content creation speed.
6. Avoid broad rewrites. Each dev slice should be safe to hand to a worker agent and ship after lint, build, PM2 restart, and nginx reload.

Good analysis outputs include:

- the user problem or workflow gap
- comparable modern product pattern being adapted
- exact files/modules likely involved
- data/API changes if needed
- UI states and edge cases
- acceptance criteria small enough for one worker pass

## Deployment / Operations

The project owner has requested deployment as the final step after successful builds for code changes. Push git only when the user explicitly asks for that action.

Environment map:

| Environment | Public URL | App directory | PostgreSQL database | App PM2 process | Worker PM2 process | Port |
| --- | --- | --- | --- | --- | --- | --- |
| Production | `https://funchinese.io.vn` | `/root/funchinese-production` | `funchinese_production` | `funchinese-production` | `funchinese-production-worker` | `3004` |
| Staging | `https://stg.funchinese.io.vn` | `/root/funchinese` | `funchinese` | `funchinese-staging` | `funchinese-staging-worker` | `3003` |

The two databases are independent. Do not clone, restore, or overwrite either database as part of a normal deployment. The environments currently share the configured private S3 bucket, so avoid destructive media tests in staging until a separate staging bucket is provisioned.

Suggested staging flow:

```bash
cd /root/funchinese
git status --short
npm run lint
npm run build
pm2 restart funchinese-staging
pm2 restart funchinese-staging-worker
```

Suggested production flow (only when production deployment is explicitly requested):

```bash
cd /root/funchinese-production
git status --short
npm run lint
npm run build
pm2 status
pm2 restart funchinese-production
pm2 restart funchinese-production-worker
nginx -t
nginx -s reload
```

After changing the PM2 process topology, run `pm2 save`. Nginx routes are defined in `nginx/funchinese.io.vn.conf`; production proxies to port `3004` and staging proxies to port `3003`.

If `pm2 status` shows a different process name, restart that inspected process instead of guessing.

Git push flow:

```bash
git status --short
git diff -- <intended-files>
git add <intended-files>
git commit -m "<clear message>"
git push
```

Never stage unrelated generated uploads/audio or user changes unless the task explicitly requests them.

## Continuation After Context Or Token Loss

Agents cannot reliably schedule themselves to resume later. If context is interrupted or token budget is exhausted, resume by reading:

1. `AGENTS.md`
2. `docs/DEVELOPMENT_AGENT.md`
3. `CLAUDE.md`
4. The relevant `docs/features/*.md`
5. `git status --short --branch`

Then continue from the last concrete checkpoint. If the user requested a 5-hour pause, wait for the user/session runner to re-invoke the agent after that time; do not invent background execution.

## Feature Docs Map

- Auth: `docs/features/authentication.md`
- Courses/lessons: `docs/features/courses-lessons.md`
- Flashcard/SM-2: `docs/features/flashcard.md`
- HSK quiz: `docs/features/quiz-hsk.md`
- AI quiz/questions: `docs/features/ai-quiz.md`
- Classes: `docs/features/classes.md`
- Assignments/grading: `docs/features/assignments.md`
- Gamification/XP: `docs/features/gamification.md`
- TTS/audio: `docs/features/tts.md`
- Admin theme: `docs/features/admin-theme.md`
