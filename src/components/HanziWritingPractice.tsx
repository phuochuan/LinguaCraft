"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import HanziWriter from "hanzi-writer";
import { ArrowRight, PencilOff, Play, RotateCcw, X } from "lucide-react";
import { VocabularyAudioButton } from "@/components/VocabularyAudioButton";

interface HanziWritingPracticeProps {
  open: boolean;
  onClose: () => void;
  vocabulary: {
    id: string;
    hanzi: string;
    pinyin: string;
    meaningVi: string;
    audioUrl: string | null;
  };
}

type CharacterResult = { mistakes: number; completed: boolean };

const HAN_CHARACTER = /\p{Script=Han}/u;

export function getPracticeCharacters(text: string): string[] {
  return Array.from(text).filter((character) => HAN_CHARACTER.test(character));
}

export function HanziWritingPractice({ open, onClose, vocabulary }: HanziWritingPracticeProps) {
  const targetRef = useRef<HTMLDivElement>(null);
  const writerRef = useRef<HanziWriter | null>(null);
  const [characterIndex, setCharacterIndex] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [strokeProgress, setStrokeProgress] = useState(0);
  const [characterComplete, setCharacterComplete] = useState(false);
  const [results, setResults] = useState<Record<number, CharacterResult>>({});
  const [practiceRun, setPracticeRun] = useState(0);
  const characters = useMemo(() => getPracticeCharacters(vocabulary.hanzi), [vocabulary.hanzi]);
  const character = characters[characterIndex];
  const loadKey = `${practiceRun}:${characterIndex}:${character ?? ""}`;
  const [loadStatus, setLoadStatus] = useState<{ key: string; status: "ready" | "error" } | null>(null);
  const loading = loadStatus?.key !== loadKey;
  const loadError = loadStatus?.key === loadKey && loadStatus.status === "error";
  const allComplete = characters.length > 0 && characterIndex === characters.length - 1 && characterComplete;

  const startQuiz = useCallback((writer: HanziWriter, index: number) => {
    setMistakes(0);
    setStrokeProgress(0);
    setCharacterComplete(false);
    void writer.quiz({
      leniency: 1.25,
      showHintAfterMisses: 2,
      markStrokeCorrectAfterMisses: 4,
      acceptBackwardsStrokes: false,
      highlightOnComplete: true,
      onMistake: (stroke) => {
        setMistakes(stroke.totalMistakes);
      },
      onCorrectStroke: (stroke) => {
        setStrokeProgress(stroke.strokeNum + 1);
      },
      onComplete: (summary) => {
        setMistakes(summary.totalMistakes);
        setCharacterComplete(true);
        setResults((current) => ({
          ...current,
          [index]: { mistakes: summary.totalMistakes, completed: true },
        }));
      },
    });
  }, []);

  useEffect(() => {
    if (!open || !character || !targetRef.current) return;

    let disposed = false;
    targetRef.current.replaceChildren();

    const size = Math.min(320, Math.max(240, window.innerWidth - 64));
    const writer = HanziWriter.create(targetRef.current, character, {
      width: size,
      height: size,
      padding: 18,
      showCharacter: false,
      showOutline: true,
      outlineColor: "#d7d8df",
      strokeColor: "#6750a4",
      highlightColor: "#f59e0b",
      drawingColor: "#1d1b20",
      drawingWidth: 7,
      strokeWidth: 5,
      charDataLoader: async (requestedCharacter) => {
        const response = await fetch(`/api/hanzi/${encodeURIComponent(requestedCharacter)}`);
        if (!response.ok) throw new Error("Không tải được dữ liệu nét chữ");
        return response.json();
      },
      onLoadCharDataSuccess: () => {
        if (disposed) return;
        setLoadStatus({ key: loadKey, status: "ready" });
        startQuiz(writer, characterIndex);
      },
      onLoadCharDataError: () => {
        if (disposed) return;
        setLoadStatus({ key: loadKey, status: "error" });
      },
    });
    writerRef.current = writer;

    return () => {
      disposed = true;
      writer.cancelQuiz();
      writerRef.current = null;
    };
  }, [character, characterIndex, loadKey, open, practiceRun, startQuiz]);

  const handleClose = useCallback(() => {
    writerRef.current?.cancelQuiz();
    setCharacterIndex(0);
    setResults({});
    setMistakes(0);
    setStrokeProgress(0);
    setCharacterComplete(false);
    setPracticeRun((run) => run + 1);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") handleClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [handleClose, open]);

  if (!open) return null;

  const reset = () => {
    const writer = writerRef.current;
    if (!writer) return;
    writer.cancelQuiz();
    startQuiz(writer, characterIndex);
  };

  const showAnimation = async () => {
    const writer = writerRef.current;
    if (!writer) return;
    writer.cancelQuiz();
    setCharacterComplete(false);
    await writer.animateCharacter();
    startQuiz(writer, characterIndex);
  };

  const totalMistakes = Object.values(results).reduce((sum, result) => sum + result.mistakes, 0)
    + (characterComplete ? 0 : mistakes);
  const stars = totalMistakes === 0 ? 3 : totalMistakes <= 3 ? 2 : 1;

  const restartAll = () => {
    setResults({});
    setMistakes(0);
    setStrokeProgress(0);
    setCharacterComplete(false);
    setCharacterIndex(0);
    setPracticeRun((run) => run + 1);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hanzi-writing-title"
      onMouseDown={(event) => event.target === event.currentTarget && handleClose()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="max-h-[95vh] w-full overflow-y-auto rounded-t-3xl bg-surface-container-lowest shadow-2xl sm:max-w-xl sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-outline-variant/20 bg-surface-container-lowest px-5 py-4">
          <div>
            <h2 id="hanzi-writing-title" className="font-extrabold text-on-surface">Luyện viết Hán tự</h2>
            <p className="text-xs text-on-surface-variant">Viết đúng thứ tự và hướng của từng nét</p>
          </div>
          <button onClick={handleClose} aria-label="Đóng" className="rounded-full p-2 text-on-surface-variant hover:bg-surface-container">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          {characters.length === 0 ? (
            <div className="py-12 text-center">
              <PencilOff className="mx-auto mb-2 h-10 w-10 text-on-surface-variant/40" aria-hidden="true" />
              <p className="font-bold text-on-surface">Nội dung này chưa có Hán tự để luyện viết.</p>
            </div>
          ) : allComplete ? (
            <div className="py-8 text-center">
              <div className="mb-3 text-5xl">{Array.from({ length: 3 }, (_, index) => index < stars ? "⭐" : "☆").join("")}</div>
              <h3 className="text-xl font-extrabold text-on-surface">Hoàn thành {vocabulary.hanzi}!</h3>
              <p className="mt-2 text-sm text-on-surface-variant">
                {totalMistakes === 0 ? "Tuyệt vời, em viết đúng tất cả các nét." : `Em đã hoàn thành với ${totalMistakes} lần cần thử lại.`}
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <button
                  onClick={restartAll}
                  className="rounded-xl border border-outline-variant/30 px-5 py-2.5 text-sm font-bold text-on-surface hover:bg-surface-container"
                >
                  Luyện lại
                </button>
                <button onClick={handleClose} className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary hover:brightness-110">
                  Xong
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="chinese-text text-3xl font-bold text-primary">{character}</span>
                    <span className="text-sm font-semibold text-on-surface-variant">{vocabulary.pinyin}</span>
                  </div>
                  <p className="text-sm text-on-surface-variant">{vocabulary.meaningVi}</p>
                </div>
                <VocabularyAudioButton vocabularyId={vocabulary.id} initialAudioUrl={vocabulary.audioUrl} label="Nghe" />
              </div>

              <div className="mb-3 flex items-center justify-between text-xs font-semibold text-on-surface-variant">
                <span>Chữ {characterIndex + 1}/{characters.length}</span>
                <span>{mistakes > 0 ? `${mistakes} lần thử lại` : strokeProgress > 0 ? `${strokeProgress} nét đúng` : "Bắt đầu từ nét đầu tiên"}</span>
              </div>

              <div className="relative mx-auto aspect-square max-w-[320px] overflow-hidden rounded-2xl border-2 border-outline-variant/30 bg-white touch-none">
                <div className="pointer-events-none absolute inset-0">
                  <div className="absolute left-1/2 top-0 h-full border-l border-dashed border-outline-variant/40" />
                  <div className="absolute left-0 top-1/2 w-full border-t border-dashed border-outline-variant/40" />
                  <div className="absolute left-1/2 top-[-21%] h-[142%] rotate-45 border-l border-dashed border-outline-variant/20" />
                  <div className="absolute left-1/2 top-[-21%] h-[142%] -rotate-45 border-l border-dashed border-outline-variant/20" />
                </div>
                <div ref={targetRef} className="relative z-[1] flex h-full w-full items-center justify-center" />
                {loading && <div className="absolute inset-0 z-[2] flex items-center justify-center bg-white/80 text-sm text-on-surface-variant">Đang tải nét chữ…</div>}
                {loadError && <div className="absolute inset-0 z-[2] flex items-center justify-center bg-white p-6 text-center text-sm text-error">Chưa có dữ liệu nét cho chữ này.</div>}
              </div>

              <p className="mt-3 text-center text-xs text-on-surface-variant">
                Viết trong ô bằng ngón tay, bút cảm ứng hoặc chuột. Sau 2 lần sai, nét gợi ý sẽ hiện lên.
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button onClick={reset} disabled={loading || loadError} className="flex items-center gap-1.5 rounded-xl border border-outline-variant/30 px-4 py-2 text-sm font-bold text-on-surface hover:bg-surface-container disabled:opacity-40">
                  <RotateCcw className="h-[18px] w-[18px]" aria-hidden="true" /> Viết lại
                </button>
                <button onClick={showAnimation} disabled={loading || loadError} className="flex items-center gap-1.5 rounded-xl border border-outline-variant/30 px-4 py-2 text-sm font-bold text-primary hover:bg-primary/5 disabled:opacity-40">
                  <Play className="h-[18px] w-[18px]" aria-hidden="true" /> Xem thứ tự nét
                </button>
                {characterComplete && characterIndex < characters.length - 1 && (
                  <button onClick={() => setCharacterIndex((index) => index + 1)} className="flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2 text-sm font-bold text-on-primary hover:brightness-110">
                    Chữ tiếp theo <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
