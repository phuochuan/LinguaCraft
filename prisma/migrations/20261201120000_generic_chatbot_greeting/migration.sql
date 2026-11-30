ALTER TABLE "app_settings" ALTER COLUMN "chatbotSlogan" SET DEFAULT 'Xin chào! Cùng học ngoại ngữ mỗi ngày với LinguaCraft.';
UPDATE "app_settings" SET "chatbotSlogan" = 'Xin chào! Cùng học ngoại ngữ mỗi ngày với LinguaCraft.' WHERE "chatbotSlogan" = '你好！每天进步一点点，一起快乐学中文！';
