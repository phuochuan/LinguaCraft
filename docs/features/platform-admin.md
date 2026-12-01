# LinguaCraft Platform Admin foundation

`/platform` is a separate Platform Owner area for Organization and Personal Centres. Its navigation and API are separate from the legacy `/admin` teacher workspace. Platform authority requires an authenticated, enabled `User` whose immutable database ID is in `PLATFORM_OWNER_USER_IDS` (comma-separated). An unset variable denies everyone. The legacy `teacher` role never grants platform access. Each `/api/platform/*` handler repeats the same authorization check; a protected layout alone is insufficient.

## Setup

1. Apply reviewed migrations in the intended database. `20261130170000_add_tenant_foundation` adds centre metadata; `20261201100000_add_tenant_teaching_languages` adds centre languages; `20261201110000_add_tenant_courses` adds centre-owned draft courses. The fresh-install migration chain also creates `app_settings` before its existing chatbot migration.
2. Find the platform owner's existing `users.id` in the intended database and set `PLATFORM_OWNER_USER_IDS` in that environment. Keep the value server-side. The account must be enabled and sign in normally.
3. Open `/platform`. The area can create a centre, search/filter centre metadata, change name/type/plan/operating/billing status with a required reason, and read the audit trail. Personal → Organization preserves the tenant ID and owner; the reverse transition is blocked.

Centre creation is atomic with an owner membership and audit event. Owner membership starts `INVITED` even when the email matches an existing user. The invited person signs in with that same email, opens `/centres`, and explicitly accepts. Only then does the server set the membership `ACTIVE` and write an audit event. Acceptance is blocked for suspended/archived centres and restricted/canceled billing states. Email delivery is not implemented, so Platform Owner must communicate the invitation outside the app. Slug uniqueness is enforced by the database. Updating a centre uses an `updatedAt` check to reject a conflicting write.

`/centres/[slug]` is an owner-only centre summary. Its server query requires an active owner membership for the exact slug; it does not query legacy learning tables. `/centres/[slug]/courses` can create/list draft centre courses in a configured teaching language. The API resolves the tenant from the exact slug and active owner membership server-side; it rejects create when the centre is suspended, archived, restricted or canceled. These draft courses are not yet publishable or available to students. `GET /api/my-centres` returns only this user's active owner memberships and invitations addressed to their current database email. The invitation acceptance route verifies the email and role again inside a transaction.

## Current boundary

The new tables only manage centre metadata. Legacy courses, classes, assignments, media, jobs and learning records still have no `tenantId` and continue to use their existing access model. Plan and operating status are not enforced by those legacy APIs. Do not enable multiple production centres for learning CRUD until each relevant read/write path is tenant-scoped and migration/backfill has been validated. Independent student learning must remain separate from tenant learning data.

New centre-owned draft courses, chapters and lessons use `tenantId` and owner-checked `/api/centres/[slug]/courses/**` routes. They are separate from legacy HSK learning tables and are not available to students yet. Owners can create a public centre page and blog at `/centres/[slug]/website`; public URLs use `/c/[slug]`. Publication is explicit, and suspended/archived centres or draft sites/posts stay out of public routes and sitemap. Set `NEXT_PUBLIC_APP_ORIGIN` to the live LinguaCraft origin before using public SEO URLs.

This foundation intentionally has no payment processing, quota enforcement, owner transfer, impersonation, invitation delivery, or deletion. Platform Owner sees owner contact and operational metadata, not cross-tenant private student content.
