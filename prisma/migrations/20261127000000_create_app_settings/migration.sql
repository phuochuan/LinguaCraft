-- Some earlier installations created this table outside Prisma migrations.
-- Establish it for fresh installs before the existing chatbot-settings migration.
CREATE TABLE IF NOT EXISTS "app_settings" (
  "id" TEXT NOT NULL DEFAULT 'global',
  "theme" TEXT NOT NULL DEFAULT 'red',
  "themeMode" TEXT NOT NULL DEFAULT 'light',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "app_settings_pkey" PRIMARY KEY ("id")
);
