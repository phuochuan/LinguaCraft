import { DEFAULT_CHATBOT_PLAYBACK_RATE } from "./chatbot-config";

export function configureChatbotAudio(audio: HTMLAudioElement, rate = DEFAULT_CHATBOT_PLAYBACK_RATE) {
  audio.defaultPlaybackRate = rate;
  audio.playbackRate = rate;
  audio.preservesPitch = true;
}
