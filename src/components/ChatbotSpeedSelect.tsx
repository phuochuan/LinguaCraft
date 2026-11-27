"use client";

import { CHATBOT_PLAYBACK_RATES } from "@/lib/chatbot-config";

export function ChatbotSpeedSelect({ value, onChange }: { value: number; onChange: (rate: number) => void }) {
  return (
    <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface-variant">
      Tốc độ
      <select aria-label="Tốc độ đọc câu chào" value={value} onChange={(event) => onChange(Number(event.target.value))} className="rounded-lg border border-outline-variant/25 bg-surface-container-lowest px-2 py-1.5 text-on-surface">
        {CHATBOT_PLAYBACK_RATES.map((rate) => <option key={rate} value={rate}>{rate}×{rate === 0.85 ? " · Chậm" : rate === 1 ? " · Thường" : ""}</option>)}
      </select>
    </label>
  );
}
