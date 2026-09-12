ALTER TABLE "classes"
ADD COLUMN "closedAt" TIMESTAMP(3);

ALTER TABLE "class_members"
ADD COLUMN "xpAtJoin" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "xpAtClose" INTEGER;

ALTER TABLE "submissions"
ADD COLUMN "xpAwardedAt" TIMESTAMP(3);

ALTER TABLE "assignments"
ALTER COLUMN "xpReward" SET DEFAULT 5;

UPDATE "assignments"
SET "xpReward" = 5;

UPDATE "class_members" cm
SET "xpAtJoin" = GREATEST(
  u.xp - COALESCE((
    SELECT SUM(da."xpEarned")::integer
    FROM "daily_activity" da
    WHERE da."userId" = cm."userId"
      AND da.date >= cm."joinedAt"::date
  ), 0),
  0
)
FROM "users" u
WHERE u.id = cm."userId";

UPDATE "class_members" cm
SET "xpAtClose" = u.xp
FROM "users" u, "classes" c
WHERE u.id = cm."userId"
  AND c.id = cm."classId"
  AND c."isActive" = false;

UPDATE "classes"
SET "closedAt" = "updatedAt"
WHERE "isActive" = false
  AND "closedAt" IS NULL;
