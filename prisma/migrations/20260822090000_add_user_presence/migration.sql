ALTER TABLE "user_login_sessions"
ADD COLUMN "lastHeartbeatAt" TIMESTAMP(3),
ADD COLUMN "lastInteractionAt" TIMESTAMP(3),
ADD COLUMN "currentPath" TEXT,
ADD COLUMN "currentArea" TEXT;

CREATE INDEX "user_login_sessions_lastHeartbeatAt_idx"
ON "user_login_sessions"("lastHeartbeatAt");

CREATE INDEX "user_login_sessions_userId_lastHeartbeatAt_idx"
ON "user_login_sessions"("userId", "lastHeartbeatAt");
