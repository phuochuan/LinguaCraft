CREATE TABLE "user_login_sessions" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "loginAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "logoutAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "revokeReason" TEXT,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "user_login_sessions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "user_login_sessions_userId_loginAt_idx"
ON "user_login_sessions"("userId", "loginAt");

CREATE INDEX "user_login_sessions_lastSeenAt_idx"
ON "user_login_sessions"("lastSeenAt");

CREATE INDEX "user_login_sessions_expiresAt_idx"
ON "user_login_sessions"("expiresAt");

CREATE INDEX "user_login_sessions_logoutAt_revokedAt_expiresAt_idx"
ON "user_login_sessions"("logoutAt", "revokedAt", "expiresAt");

ALTER TABLE "user_login_sessions"
ADD CONSTRAINT "user_login_sessions_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
