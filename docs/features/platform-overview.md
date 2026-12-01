# LinguaCraft platform overview

## Product and roles

LinguaCraft serves multiple independent language centres and independent teachers. A global User signs in once; TenantMembership defines the user's role in a centre. Platform Owner is a separate server-side authority configured by immutable User IDs. Personal Centre means a teacher operating a teaching business, not a student's individual learning account.

The original Chinese learning engine remains available as an independent learning area. Its `teacher` and `student` global roles are inherited implementation details. They do not grant centre ownership or Platform Owner access.

## Current centre workflow

- Platform Owner creates Organization or Personal Centre, chooses teaching languages and an owner, then manages status and plan metadata with an audit reason.
- The invited owner signs in with the invited email and explicitly accepts in `/centres`.
- An active owner can open `/centres/[slug]` and create draft courses, chapters and lessons under that centre in one of its configured teaching languages.
- An active owner can edit a public centre website and blog. The website and each article require explicit publication. Public URLs live under `/c/[slug]`; unpublished content does not enter the sitemap.
- New centre courses use `tenantId`; HSK content in the legacy `courses` table has no tenant ownership and is not shown as centre-owned content.

The centre workspace is still an incremental product. Tenant membership for staff and students, enrollment, classes, assignments, publishable lessons, fees, plan entitlement and quota enforcement are not complete. The preview in `ui_ux/main.html` demonstrates intended flows, not live backend functionality. Set `NEXT_PUBLIC_APP_ORIGIN` to the actual LinguaCraft domain before publishing SEO pages; otherwise canonical URLs may point to the legacy `NEXTAUTH_URL`.

## Inherited Chinese learning area

The independent student area under `/home/student` includes HSK courses, flashcards, quizzes, mock exams, Hanzi writing, assignments, schedules, XP, streaks and progress. The teacher area under `/admin` manages those legacy classes and learning records. These modules are currently Chinese-specific and must remain clearly identified as such until language adapters and server-side tenant isolation are implemented.

## Privacy boundary for LinguaCraft AI

The information assistant combines indexed feature docs with a fixed, permission-filtered live database summary. It must not claim that preview workflows are live, or that legacy learning records are centre-scoped. It cannot run model-generated SQL, modify data or read secrets, contact identifiers, private submissions or another student's personalized records.

## User activity timing

Visible authenticated student and teacher layouts emit a heartbeat every 60 seconds. The system stores a safe pathname, server-generated area label, timestamps and coarse activity counts. It does not record typed text. A path change or gap longer than 10 minutes starts a new visit.
