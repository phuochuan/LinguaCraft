# FunChinese Project Audit

Last reviewed: 2026-04-30

## Current Health

- Production build passes with `npm run build`.
- PM2 production process is `funchinese`, running `npm start` from `/root/funchinese`.
- Next.js serves on port `3003` in production.
- No formal test script exists in `package.json`.
- ESLint currently fails with 105 errors.

## Changes Made In This Audit

- Migrated the deprecated Next.js `src/middleware.ts` convention to `src/proxy.ts`.
- Removed unsupported `eslint` config from `next.config.ts`.
- Removed duplicate `NextConfig` import from `next.config.ts`.
- Verified `npm run build` after the migration.

## Main Risks

1. ESLint is not clean.
   - Most errors come from React Compiler / hooks rules such as `react-hooks/set-state-in-effect` and `react-hooks/purity`.
   - Several files still use `any`, especially auth, lesson content editing, profile, schedule, and XP helpers.
   - Some JSX text contains unescaped quotes.

2. Build hides quality problems.
   - `next.config.ts` still has `typescript.ignoreBuildErrors: true`.
   - This lets production build pass even when type quality is not ready.

3. No automated regression tests.
   - There is no `test` script.
   - Critical flows such as login redirects, quiz submit, assignment submit, flashcard review, and admin CRUD rely on manual testing.

4. Dirty generated files are present in the worktree.
   - `public/uploads/**`, `public/audio/zh/**`, `.codex`, and `output.mp3` should not be staged unless intentionally part of a task.

## Priority Backlog

### P0 - Stabilize Build And Deployment

- Keep `npm run build` green.
- Keep `src/proxy.ts` aligned with Next.js 16 docs.
- Decide whether generated uploads/audio should be ignored, committed, or moved to external storage only.
- Configure GitHub credentials on the server if deployments must push directly from this machine.

### P1 - Make Lint Actionable

- Fix `src/hooks/useAdminTheme.tsx` first because it has a direct ordering error: `applyTheme` is used before declaration.
- Replace impure render calls such as `Date.now()` with state/effect-driven timestamps or precomputed values.
- Refactor data-loading effects so state updates happen through async callbacks or a data fetching abstraction.
- Type the major `any` hotspots.
- Escape literal quotes in JSX text.

### P2 - Add Tests

- Add a real `test` script.
- Start with API route tests for auth/role checks and quiz submit scoring.
- Add Playwright smoke tests for:
  - public landing page
  - login redirect behavior
  - student dashboard
  - admin dashboard access

### P3 - Product Development

- Improve teacher/admin workflows first: class management, assignments, grading, and content editing.
- Improve student learning loops next: flashcards, timed quiz, AI quiz review, schedule, and progress UX.
- Add observability for API errors and long-running AI/TTS operations.

## Recommended Agent Loop

For each development cycle:

1. Pick one feature or lint cluster.
2. Read the relevant local docs in `node_modules/next/dist/docs/` and `docs/features/`.
3. Make a small scoped patch.
4. Run `npm run build`.
5. Run `npx eslint . --quiet` and record remaining count.
6. Commit only intended files.
7. Deploy with PM2/nginx only after build passes.
