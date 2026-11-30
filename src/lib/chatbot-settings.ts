import "server-only";
import { prisma } from "@/lib/prisma";
import { s3Service } from "@/lib/s3-service";
import { appPath } from "@/lib/app-url";
import { DEFAULT_CHATBOT_IMAGE, DEFAULT_CHATBOT_SLOGAN } from "@/lib/chatbot-config";
import { generateZhAudio } from "@/lib/tts";

export async function getChatbotConfig() {
  const setting = await prisma.appSetting.findUnique({ where: { id: "global" } });
  const slogan = setting?.chatbotSlogan ?? DEFAULT_CHATBOT_SLOGAN;
  const audioKey = setting?.chatbotAudioKey ?? (typeof slogan === "string" && /\p{Script=Han}/u.test(slogan)
    ? await generateZhAudio(slogan, "sentences").catch(() => null)
    : null);
  return {
    slogan,
    imageUrl: setting?.chatbotImageKey
      ? await s3Service.getPresignedUrl(setting.chatbotImageKey)
      : appPath(DEFAULT_CHATBOT_IMAGE),
    audioUrl: audioKey
      ? await s3Service.getPresignedUrl(audioKey)
      : null,
  };
}
