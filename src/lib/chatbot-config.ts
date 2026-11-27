export const DEFAULT_CHATBOT_SLOGAN = "你好！每天进步一点点，一起快乐学中文！";
export const DEFAULT_CHATBOT_IMAGE = "/ai/funchinese-ai-panda.webp";
export const DEFAULT_CHATBOT_PLAYBACK_RATE = 0.85;
export const CHATBOT_PLAYBACK_RATES = [0.7, 0.85, 1, 1.3] as const;
export type ChatbotConfig = { slogan: string; imageUrl: string; audioUrl: string | null };
