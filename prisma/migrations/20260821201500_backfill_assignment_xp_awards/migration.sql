UPDATE "submissions" s
SET "xpAwardedAt" = g."gradedAt"
FROM "grades" g
WHERE g."submissionId" = s.id
  AND g.passed = true
  AND s."xpAwardedAt" IS NULL;
