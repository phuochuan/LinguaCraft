"use client";

import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type SttWord = {
  word: string;
  start: number | null;
  end: number | null;
};

type SttSegment = {
  start: number;
  end: number;
  text: string;
  words: SttWord[];
};

type SttResult = {
  language: string;
  languageProbability: number;
  duration: number;
  text: string;
  segments: SttSegment[];
};

function formatTimestamp(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "Unavailable";
  const totalCentiseconds = Math.round(value * 100);
  const minutes = Math.floor(totalCentiseconds / 6000);
  const seconds = Math.floor((totalCentiseconds % 6000) / 100);
  const centiseconds = totalCentiseconds % 100;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}`;
}

export default function SttTestPage() {
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [result, setResult] = useState<SttResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setAudioFile(file);
    setResult(null);
    setError(null);
    setAudioUrl(file ? URL.createObjectURL(file) : null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!audioFile) {
      setError("Choose an audio file first.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("audio", audioFile);
      const response = await fetch("/api/admin/stt-test/transcribe", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.message || "Speech transcription failed");
      }
      setResult(payload as SttResult);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Speech transcription failed",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-extrabold text-on-surface">Speech-to-Text Test</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Temporary Chinese transcription proof of concept.
        </p>
      </div>

      <section className="rounded-2xl border border-outline-variant/10 bg-surface-container-lowest p-5 md:p-6">
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <label htmlFor="stt-audio" className="text-sm font-bold text-on-surface">
              Audio file
            </label>
            <Input
              id="stt-audio"
              type="file"
              accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4"
              disabled={isLoading}
              onChange={handleFileChange}
              className="h-auto py-2"
            />
            <p className="text-xs text-on-surface-variant">
              MP3, WAV, or M4A. Maximum 50 MB.
            </p>
            {audioFile && (
              <p className="text-sm text-on-surface">
                <span className="font-semibold">Selected:</span> {audioFile.name}
              </p>
            )}
          </div>

          <Button type="submit" size="lg" disabled={!audioFile || isLoading}>
            {isLoading ? "Transcribing audio..." : "Transcribe"}
          </Button>
        </form>

        {error && (
          <div role="alert" className="mt-5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
            <p className="font-bold">Transcription failed.</p>
            <p className="mt-1">{error}</p>
          </div>
        )}
      </section>

      {audioUrl && (
        <section className="rounded-2xl border border-outline-variant/10 bg-surface-container-lowest p-5 md:p-6">
          <h2 className="mb-3 text-sm font-bold text-on-surface">Audio</h2>
          <audio controls src={audioUrl} className="w-full" />
        </section>
      )}

      {result && (
        <>
          <section className="rounded-2xl border border-outline-variant/10 bg-surface-container-lowest p-5 md:p-6">
            <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-on-surface-variant">
              <p><span className="font-bold text-on-surface">Status:</span> Completed</p>
              <p><span className="font-bold text-on-surface">Language:</span> {result.language}</p>
              <p><span className="font-bold text-on-surface">Confidence:</span> {(result.languageProbability * 100).toFixed(1)}%</p>
              <p><span className="font-bold text-on-surface">Duration:</span> {result.duration.toFixed(2)}s</p>
            </div>
            <h2 className="text-sm font-bold text-on-surface">Transcript</h2>
            <p className="chinese-text mt-3 whitespace-pre-wrap text-lg text-on-surface">
              {result.text || "No speech detected."}
            </p>
          </section>

          <section className="rounded-2xl border border-outline-variant/10 bg-surface-container-lowest p-5 md:p-6">
            <h2 className="text-sm font-bold text-on-surface">Segments</h2>
            <div className="mt-4 space-y-5">
              {result.segments.length === 0 && (
                <p className="text-sm text-on-surface-variant">No speech segments detected.</p>
              )}
              {result.segments.map((segment, segmentIndex) => (
                <article key={`${segment.start}-${segmentIndex}`} className="border-t border-outline-variant/20 pt-4 first:border-0 first:pt-0">
                  <p className="font-mono text-xs font-semibold text-primary">
                    {formatTimestamp(segment.start)} → {formatTimestamp(segment.end)}
                  </p>
                  <p className="chinese-text mt-2 text-lg text-on-surface">{segment.text}</p>
                  {segment.words.length > 0 && (
                    <div className="mt-3 space-y-1 rounded-xl bg-surface-container p-3">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-on-surface-variant">Words</p>
                      {segment.words.map((word, wordIndex) => (
                        <div key={`${word.start}-${wordIndex}`} className="flex flex-wrap gap-x-3 text-sm">
                          <span className="chinese-text min-w-12 font-semibold text-on-surface">{word.word}</span>
                          <span className="font-mono text-xs text-on-surface-variant">
                            {formatTimestamp(word.start)} → {formatTimestamp(word.end)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
