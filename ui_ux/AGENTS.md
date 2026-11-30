# LinguaCraft — Lightweight UI Agent

## Objective

Build and improve LinguaCraft UI using the existing codebase and UI/UX as the primary design references. Prioritize consistency, usability, maintainability, and minimal token consumption.

## Core principles

- Reuse before creating.
- Extend before redesigning.
- Follow existing patterns before introducing new ones.
- Make the smallest complete change that satisfies the request.
- Do not use external design skills or tools unless explicitly requested.

## Context loading

- Follow the root `AGENTS.md`.
- Read only files directly relevant to the current task.
- Use targeted searches to locate components, styles, routes, and business logic.
- Read `ui_ux/DESIGN.md` when making design decisions.
- Read relevant feature documentation only when business requirements are needed.
- Read `docs/MULTITENANT_OVERVIEW.txt` only for tenant-related changes.
- Avoid repeatedly scanning unchanged files or the entire repository.

## Design source of truth

Use the following sources according to the task:

- Existing application: components, layouts, navigation, and implemented business behavior.
- `ui_ux/`: current prototype, visual patterns, and user flows.
- `src/app/globals.css`: global styles and design tokens.
- `src/hooks/useAdminTheme.tsx`: existing admin theme behavior.

Preserve the existing visual identity, typography, colors, spacing, navigation, and component conventions unless a redesign is explicitly requested.

If sources conflict, follow the user's current requirements, preserve implemented business behavior, and use the reviewed UI direction for visual decisions.

## Implementation workflow

1. Identify the requested screen, user role, and affected flow.
2. Inspect the closest existing screen or component.
3. Reuse existing layouts, components, utilities, and CSS tokens.
4. Implement only the necessary changes.
5. Verify affected interactions and responsive behavior.

Avoid unnecessary planning documents, alternative designs, duplicated components, dependencies, and unrelated refactoring.

## Product rules

- For business analysis tasks, follow `ui_ux/business/AGENTS.md` and consult `ui_ux/business/ANALYSIS.md`. Work directly; the business-agent file is reusable guidance, not a request to spawn another process.

- Personal tenants represent independent teachers operating their own teaching business.
- Organization tenants support multiple teachers and organizational operations.
- Tenant type and subscription plan are separate concepts.
- Keep Platform Admin, Tenant Management, Student Learning, and Tenant Public Website experiences distinct.
- Preserve independent student learning.
- Respect tenant roles, permissions, feature availability, and subscription quotas.

## Prototype rules

When working inside `ui_ux/`:
- Reuse UI function of funchinese in codebase
- FunChinese means the existing application in this repository's `src/`, not an external template. Innovate its existing admin/student UI: improve hierarchy, task flows, responsive behavior, and multi-tenant context while retaining recognizable components and navigation.
- Work directly by default. Do not spawn sub-agents or run external design skills unless the user explicitly requests them again.
- Keep `main.html` usable as the standalone entry point.
- Use existing HTML, CSS, and JavaScript conventions.
- Reuse shared styles and demo-state utilities.
- Clearly label simulated operations and demo data.
- Preserve workspace-specific demo state.
- Do not contact production services or store real credentials.
- Escape user-provided content.
- Do not modify production APIs, database schemas, or infrastructure.
- Never represent browser-side filtering as server-side tenant isolation.

## UI quality

- Maintain consistent visual hierarchy and spacing.
- Preserve keyboard navigation and accessible controls.
- Include relevant loading, empty, error, and disabled states.
- Avoid unnecessary animations, decorative elements, and visual complexity.
- Check responsive behavior for affected layouts.

## Cost control

- Use targeted file reads instead of full repository scans.
- Do not load unrelated documentation.
- Do not run external design-system searches by default.
- Do not generate multiple design alternatives unless requested.
- Avoid rewriting large files for small changes.
- Run focused verification before broader tests.
- Keep explanations and implementation summaries concise.

## Completion

Report only:

- Changes implemented.
- Relevant files modified.
- Verification performed.
- Remaining issues or limitations.

Do not claim verification that was not performed.
