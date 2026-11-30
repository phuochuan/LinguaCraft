# LinguaCraft prototype design direction

## Context

Vietnamese language-learning SaaS for independent teachers and language centers. The primary screen is a working tenant dashboard, with related platform, student, and public website previews.

Source requirements: `docs/MULTITENANT_OVERVIEW.txt`. Existing behavior: `docs/features/platform-overview.md`, `prisma/schema.prisma`, `src/auth.ts`, and the admin/student routes.

## Reviewed use of UI UX Pro Max

Installed from https://github.com/nextlevelbuilder/ui-ux-pro-max-skill in `.agents/skills/ui-ux-pro-max`.

The `education SaaS dashboard` design-system query suggested a marketing hero and glassmorphism. A narrower `enterprise dashboard` query returned a relevant Minimalism & Swiss Style recommendation, but its product match was General and its layout remained a marketing hero. No complete dashboard-specific system was verified, so those generated systems were not persisted as authoritative designs.

The following direction is a project-specific synthesis using applicable skill guidance, not an exact generated match.

## Existing UI is the starting point

The user explicitly requested improving the existing codebase UI. Preserve its navigation vocabulary, teacher dashboard priorities, rounded panels, and distinct admin/student shells. UI UX Pro Max refines those patterns rather than replacing them with an unrelated template.

- `src/app/admin/layout.tsx`: dark neutral sidebar, Tổng quan, Lớp học, Tài khoản, Khoá học, Bài tập, and learning-content tools.
- `src/app/admin/page.tsx`: teaching dashboard prioritizes pending grading, student count, open courses, completion, and weekly activity.
- `src/app/home/student/layout.tsx`: light sidebar and Bảng điều khiển, Lịch học, Flashcard, Bài tập, Quiz, Luyện đề, Luyện chữ.
- `src/app/home/student/page.tsx`: daily XP, streak, learning progress, and upcoming work.
- `src/hooks/useAdminTheme.tsx`: seven palettes; default primary red `#7C0000`.
- `src/app/globals.css`: surface `#f8f9fe`, text `#1a1c1e`, secondary `#006c4e`, tertiary `#774700`.

Add workspace selection and SaaS management around those existing workflows. Keep prototype files in `ui_ux`; production migration is a separate task.

## Visual and interaction decisions

- Dark neutral admin navigation, light student navigation, light neutral workspace, white content surfaces, the existing configurable primary palette, green learning/progress highlights, and restrained amber accents.
- Spacious but practical dashboard grid; clear page headings and one primary action per section.
- Readable system sans-serif fonts with Vietnamese support; 16px body text, 14px regular labels, and 12–13px secondary metadata only.
- Shared semantic CSS variables for surfaces, text, borders, actions, success, warning, and danger.
- SVG icons with accessible names on icon-only controls. No emoji-based navigation icons.
- Visible keyboard focus, minimum 44px touch controls where practical, labelled forms, inline validation, and status text that does not depend on color.
- Reduced-motion support; no decorative animation required to understand or operate the UI.
- Small-screen navigation and reflowing cards. Wide data tables may scroll in an explicitly labelled local container; the page itself should not overflow.

## Interaction contract

Use versioned local demo state scoped by workspace. Switching workspace must change all tenant-owned lists and counts. Newly created workspaces start with their own records. Invitations and plan changes are demonstrations and must not imply real delivery or payment.

Keep a persistent prototype/demo label. An analysis view may cite verified code paths, but must not pretend to scan the repository live or provide a connected AI service.

## Implementation boundary

The current schema has Tenant, Membership and centre-owned draft courses. Legacy learning tables, jobs and media are not tenant-scoped; Subscription and quota enforcement are still absent. The prototype illustrates intended workflows only and remains separate from production data.
