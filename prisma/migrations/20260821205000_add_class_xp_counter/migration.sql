ALTER TABLE "class_members"
ADD COLUMN "classXp" INTEGER NOT NULL DEFAULT 0;

UPDATE "class_members" cm
SET "classXp" = CASE
  WHEN c."isActive" = true THEN
    GREATEST(u.xp - FLOOR(cm."xpAtJoin" / 5.0)::integer, 0)
  ELSE
    GREATEST(
      FLOOR(COALESCE(cm."xpAtClose", u.xp) / 5.0)::integer
      - FLOOR(cm."xpAtJoin" / 5.0)::integer,
      0
    )
END
FROM "users" u, "classes" c
WHERE u.id = cm."userId"
  AND c.id = cm."classId";
