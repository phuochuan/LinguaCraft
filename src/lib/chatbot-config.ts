export const DEFAULT_CHATBOT_SLOGAN = "Xin chào! Cùng học ngoại ngữ mỗi ngày với LinguaCraft.";
export const DEFAULT_CHATBOT_IMAGE = "/linguacraft-mark.svg";
export const DEFAULT_CHATBOT_PLAYBACK_RATE = 0.85;
export const CHATBOT_PLAYBACK_RATES = [0.7, 0.85, 1, 1.3] as const;
export type ChatbotConfig = { slogan: string; imageUrl: string; audioUrl: string | null };
