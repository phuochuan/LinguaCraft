CREATE TABLE "user_session_activities" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "area" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "heartbeatCount" INTEGER NOT NULL DEFAULT 1,
  "interactionCount" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "user_session_activities_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "user_session_activities_sessionId_startedAt_idx"
ON "user_session_activities"("sessionId", "startedAt");

CREATE INDEX "user_session_activities_userId_startedAt_idx"
ON "user_session_activities"("userId", "startedAt");

ALTER TABLE "user_session_activities"
ADD CONSTRAINT "user_session_activities_sessionId_fkey"
FOREIGN KEY ("sessionId") REFERENCES "user_login_sessions"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_session_activities"
ADD CONSTRAINT "user_session_activities_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing tracked sessions get one neutral history point so the history panel
-- is useful immediately without inventing a longer dwell time.
INSERT INTO "user_session_activities" (
  "id", "sessionId", "userId", "path", "area", "startedAt", "lastSeenAt",
  "heartbeatCount", "interactionCount"
)
SELECT
  'backfill-' || s.id,
  s.id,
  s."userId",
  s."currentPath",
  COALESCE(s."currentArea", 'Khu vực chưa xác định'),
  COALESCE(s."lastHeartbeatAt", s."lastSeenAt", s."loginAt"),
  COALESCE(s."lastHeartbeatAt", s."lastSeenAt", s."loginAt"),
  1,
  0
FROM "user_login_sessions" s
WHERE s."currentPath" IS NOT NULL;
