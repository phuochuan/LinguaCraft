CREATE TABLE "daily_study_reminders" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "time" TEXT NOT NULL DEFAULT '19:00',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "lastSentOn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_study_reminders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "daily_study_reminders_userId_key" ON "daily_study_reminders"("userId");
CREATE INDEX "daily_study_reminders_enabled_idx" ON "daily_study_reminders"("enabled");

ALTER TABLE "daily_study_reminders"
ADD CONSTRAINT "daily_study_reminders_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
