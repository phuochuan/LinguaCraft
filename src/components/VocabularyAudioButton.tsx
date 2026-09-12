"use client";

import { useEffect, useRef, useState } from "react";

type VocabularyAudioButtonProps = {
  vocabularyId: string;
  initialAudioUrl: string | null;
  className?: string;
  iconClassName?: string;
  label?: string;
  onAudioResolved?: (url: string) => void;
};

function playbackUrl(vocabularyId: string, url: string): string {
  return url.startsWith("/audio/zh/") ? `/api/vocabulary/${vocabularyId}/audio` : url;
}

export function VocabularyAudioButton({
  vocabularyId,
  initialAudioUrl,
  className = "w-9 h-9 rounded-full bg-secondary/10 text-secondary hover:bg-secondary/20",
  iconClassName = "text-[18px]",
  label,
  onAudioResolved,
}: VocabularyAudioButtonProps) {
  const [resolvedUrl, setResolvedUrl] = useState(initialAudioUrl);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previousVocabularyIdRef = useRef(vocabularyId);

  useEffect(() => {
    if (previousVocabularyIdRef.current === vocabularyId) return;

    previousVocabularyIdRef.current = vocabularyId;
    audioRef.current?.pause();
    audioRef.current = null;
    setResolvedUrl(initialAudioUrl);
    setLoading(false);
    setPlaying(false);
    setError("");
  }, [vocabularyId, initialAudioUrl]);

  const handleClick = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setError("");

    if (playing && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
      return;
    }

    try {
      setLoading(true);
      let source = resolvedUrl ? playbackUrl(vocabularyId, resolvedUrl) : "";
      if (!source) {
        const response = await fetch(`/api/vocabulary/${vocabularyId}/audio`, { method: "POST" });
        const data = await response.json();
        if (!response.ok || !data.url || !data.playbackUrl) {
          throw new Error(data.error || "Không thể tạo audio");
        }
        setResolvedUrl(data.url);
        onAudioResolved?.(data.url);
        source = data.playbackUrl;
      }

      const audio = new Audio(source);
      audioRef.current = audio;
      audio.onended = () => setPlaying(false);
      audio.onerror = () => setPlaying(false);
      await audio.play();
      setPlaying(true);
    } catch (cause) {
      setPlaying(false);
      setError(cause instanceof Error ? cause.message : "Không thể phát audio");
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      title={error || (resolvedUrl ? "Nghe phát âm" : "Tạo và nghe phát âm")}
      aria-pressed={playing}
      className={`relative inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-70 ${playing ? "scale-105" : ""} ${className}`}
    >
      {playing && (
        <>
          <span className="pointer-events-none absolute inset-0 rounded-full border-2 border-current/30 animate-ping" />
          <span className="pointer-events-none absolute -inset-1 rounded-full border border-current/20 animate-pulse" />
        </>
      )}
      {loading ? (
        <span className="w-4 h-4 rounded-full border-2 border-current/30 border-t-current animate-spin" />
      ) : (
        <span
          className={`material-symbols-outlined ${playing ? "animate-pulse" : ""} ${iconClassName}`}
          style={{ fontVariationSettings: "'FILL' 1" }}
        >
          volume_up
        </span>
      )}
      {label && <span>{loading ? "Đang tạo audio..." : label}</span>}
    </button>
  );
}
