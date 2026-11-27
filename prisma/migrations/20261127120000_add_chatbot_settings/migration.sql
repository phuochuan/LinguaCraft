ALTER TABLE "app_settings"
ADD COLUMN "chatbotImageKey" TEXT,
ADD COLUMN "chatbotSlogan" TEXT NOT NULL DEFAULT '你好！每天进步一点点，一起快乐学中文！',
ADD COLUMN "chatbotAudioKey" TEXT;
