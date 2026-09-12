"use client";

import HanziWriter from "hanzi-writer";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type SessionItem = {
  characters: string[];
  vocabularyId: string;
  sourceHanzi: string;
  pinyin: string;
  meaningVi: string;
};

type Feedback = { kind: "correct" | "mistake"; message: string } | null;

export default function HanziWritingPage() {
  const targetRef = useRef<HTMLDivElement>(null);
  const writerRef = useRef<HanziWriter | null>(null);
  const [items, setItems] = useState<SessionItem[]>([]);
  const [started, setStarted] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [characterIndex, setCharacterIndex] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [totalXp, setTotalXp] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState("");
  const [mistakes, setMistakes] = useState(0);
  const [strokeProgress, setStrokeProgress] = useState(0);
  const [correctPulse, setCorrectPulse] = useState(0);
  const [characterComplete, setCharacterComplete] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [practiceRun, setPracticeRun] = useState(0);
  const current = items[index];
  const currentCharacter = current?.characters[characterIndex];
  const totalCharacters = items.reduce((total, item) => total + item.characters.length, 0);
  const complete = items.length > 0 && index >= items.length;

  const loadSession = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    setIndex(0);
    setCharacterIndex(0);
    setResults([]);
    setTotalXp(0);
    try {
      const response = await fetch("/api/student/hanzi-writing/session");
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Không tải được phiên luyện chữ");
      setItems(payload.items ?? []);
      setSessionId(typeof payload.sessionId === "string" ? payload.sessionId : null);
      setStarted(true);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Không tải được phiên luyện chữ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!current || !currentCharacter || !targetRef.current || !sessionId) return;
    let disposed = false;
    targetRef.current.replaceChildren();
    setBoardLoading(true);
    setBoardError("");
    setMistakes(0);
    setStrokeProgress(0);
    setCorrectPulse(0);
    setCharacterComplete(false);
    setFeedback(null);

    const size = Math.min(520, Math.max(260, window.innerWidth - 64));
    const writer = HanziWriter.create(targetRef.current, currentCharacter, {
      width: size,
      height: size,
      padding: 24,
      showCharacter: false,
      showOutline: false,
      strokeColor: "#6750a4",
      highlightColor: "#16a34a",
      drawingColor: "#1d1b20",
      drawingWidth: 8,
      strokeWidth: 6,
      drawingFadeDuration: 180,
      strokeFadeDuration: 300,
      charDataLoader: async (character) => {
        const response = await fetch(`/api/hanzi/${encodeURIComponent(character)}`);
        if (!response.ok) throw new Error("Không tải được dữ liệu nét chữ");
        return response.json();
      },
      onLoadCharDataSuccess: () => {
        if (disposed) return;
        setBoardLoading(false);
        void writer.quiz({
          leniency: 1.25,
          showHintAfterMisses: 3,
          markStrokeCorrectAfterMisses: false,
          acceptBackwardsStrokes: false,
          highlightOnComplete: true,
          onMistake: (stroke) => {
            setMistakes(stroke.totalMistakes);
            setFeedback({ kind: "mistake", message: "Nét chưa đúng, hãy thử lại." });
          },
          onCorrectStroke: (stroke) => {
            setStrokeProgress(stroke.strokeNum + 1);
            setCorrectPulse((pulse) => pulse + 1);
            setFeedback({ kind: "correct", message: "Đúng nét!" });
          },
          onComplete: (summary) => {
            setMistakes(summary.totalMistakes);
            setFeedback({ kind: "correct", message: "Đã viết đúng, đang cộng XP..." });
            void fetch("/api/student/hanzi-writing/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                sessionId,
                character: currentCharacter,
                characterIndex,
                vocabularyId: current.vocabularyId,
                mistakes: summary.totalMistakes,
              }),
            }).then(async (response) => {
              const payload = await response.json();
              if (!response.ok) throw new Error(payload.error || "Không cộng được XP");
              if (disposed) return;
              setTotalXp((xp) => xp + (payload.xpEarned ?? 0));
              setCharacterComplete(true);
              setFeedback({ kind: "correct", message: `Hoàn thành chữ! +${payload.xpEarned ?? 0} XP` });
            }).catch((error) => {
              if (disposed) return;
              setBoardError(error instanceof Error ? error.message : "Không cộng được XP");
            });
          },
        });
      },
      onLoadCharDataError: () => {
        if (disposed) return;
        setBoardLoading(false);
        setBoardError("Chưa có dữ liệu nét cho chữ này.");
      },
    });
    writerRef.current = writer;
    return () => {
      disposed = true;
      writer.cancelQuiz();
      writerRef.current = null;
    };
  }, [characterIndex, current, currentCharacter, practiceRun, sessionId]);

  const reset = () => {
    writerRef.current?.cancelQuiz();
    setPracticeRun((run) => run + 1);
  };

  const next = () => {
    if (!characterComplete) return;
    setResults((currentResults) => [...currentResults, mistakes === 0]);
    if (characterIndex < current.characters.length - 1) {
      setCharacterIndex((currentIndex) => currentIndex + 1);
      return;
    }
    setCharacterIndex(0);
    setIndex((currentIndex) => currentIndex + 1);
  };

  if (!started && !loading) return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-3xl border border-outline-variant/20 bg-surface-container-lowest p-8 text-center shadow-sm">
        <span className="material-symbols-outlined text-primary" style={{ fontSize: 64 }}>draw</span>
        <h1 className="mt-3 text-2xl font-extrabold text-on-surface">Luyện viết Hán tự</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-on-surface-variant">Viết chữ theo trí nhớ, đúng thứ tự và hướng nét. Mỗi chữ hoàn thành nhận từ 1 đến 2 XP.</p>
        <button onClick={() => void loadSession()} className="mt-6 rounded-xl bg-primary px-7 py-3 font-bold text-on-primary">Bắt đầu</button>
      </div>
    </div>
  );

  if (loading) return <div className="mx-auto max-w-3xl px-4 py-16 text-center text-on-surface-variant">Đang chuẩn bị phiên luyện chữ...</div>;

  if (loadError && items.length === 0) return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <p className="font-bold text-error">{loadError}</p>
      <button onClick={() => void loadSession()} className="mt-4 rounded-xl bg-primary px-5 py-3 font-bold text-on-primary">Thử lại</button>
    </div>
  );

  if (items.length === 0) return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-3xl border border-outline-variant/20 bg-surface-container-lowest p-8 text-center shadow-sm">
        <span className="material-symbols-outlined text-primary" style={{ fontSize: 56 }}>draw</span>
        <h1 className="mt-3 text-2xl font-extrabold text-on-surface">Chưa đủ chữ để luyện</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-on-surface-variant">Hãy luyện Flashcard trước. Những từ bạn đã luyện sẽ tự động xuất hiện tại đây.</p>
        <Link href="/home/student/flashcard" className="mt-6 inline-flex rounded-xl bg-primary px-5 py-3 font-bold text-on-primary">Đến Flashcard</Link>
      </div>
    </div>
  );

  if (complete) {
    const correctCount = results.filter(Boolean).length;
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-3xl bg-surface-container-lowest p-8 text-center shadow-sm">
          <span className="material-symbols-outlined text-secondary" style={{ fontSize: 64 }}>workspace_premium</span>
          <h1 className="mt-3 text-2xl font-extrabold text-on-surface">Hoàn thành phiên luyện chữ!</h1>
          <p className="mt-2 text-on-surface-variant">Bạn viết đúng ngay lần đầu <strong className="text-on-surface">{correctCount}/{totalCharacters}</strong> chữ.</p>
          <p className="mt-2 font-bold text-primary">Nhận được {totalXp} XP</p>
          <button onClick={() => void loadSession()} className="mt-6 rounded-xl bg-primary px-6 py-3 font-bold text-on-primary">Luyện phiên mới</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:py-10">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-primary">Luyện chữ · {index + 1}/{items.length}</p>
          <h1 className="mt-1 text-2xl font-extrabold text-on-surface">Viết chữ theo trí nhớ</h1>
          <p className="mt-1 text-sm text-on-surface-variant">Không hiện chữ mẫu hoặc nét mờ. Viết đúng thứ tự và hướng từng nét.</p>
        </div>
        <Link href="/home/student" aria-label="Thoát" className="rounded-xl p-2 text-on-surface-variant hover:bg-surface-container"><span className="material-symbols-outlined">close</span></Link>
      </div>

      <div className="mb-5 h-2 overflow-hidden rounded-full bg-surface-container-high">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(index / items.length) * 100}%` }} />
      </div>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
        <div className="rounded-3xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm sm:p-6">
          <div className="relative mx-auto aspect-square max-w-[520px] overflow-hidden rounded-2xl border-2 border-outline-variant/30 bg-white touch-none">
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute left-1/2 top-0 h-full border-l border-dashed border-outline-variant/40" />
              <div className="absolute left-0 top-1/2 w-full border-t border-dashed border-outline-variant/40" />
              <div className="absolute left-1/2 top-[-21%] h-[142%] rotate-45 border-l border-dashed border-outline-variant/20" />
              <div className="absolute left-1/2 top-[-21%] h-[142%] -rotate-45 border-l border-dashed border-outline-variant/20" />
            </div>
            <div ref={targetRef} className="relative z-[1] flex h-full w-full items-center justify-center" />
            {correctPulse > 0 && (
              <div
                key={correctPulse}
                className="pointer-events-none absolute inset-2 z-[2] rounded-xl border-4 border-green-400"
                style={{ animation: "writing-success 420ms ease-out both" }}
              />
            )}
            {boardLoading && <div className="absolute inset-0 z-[2] flex items-center justify-center bg-white/80 text-sm text-on-surface-variant">Đang tải nét chữ…</div>}
            {boardError && <div className="absolute inset-0 z-[2] flex items-center justify-center bg-white p-6 text-center text-sm text-error">{boardError}</div>}
          </div>
          <style jsx>{`
            @keyframes writing-success {
              0% { opacity: 0; transform: scale(0.985); }
              35% { opacity: 0.75; }
              100% { opacity: 0; transform: scale(1); }
            }
          `}</style>

          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={reset} disabled={boardLoading || Boolean(boardError)} className="rounded-xl bg-surface-container px-4 py-2.5 text-sm font-bold text-on-surface disabled:opacity-40">Viết lại</button>
            <button onClick={next} disabled={!characterComplete} className="ml-auto rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary disabled:opacity-40">{index === items.length - 1 && characterIndex === current.characters.length - 1 ? "Xem kết quả" : "Chữ tiếp theo"}</button>
          </div>
        </div>

        <aside className="rounded-3xl bg-surface-container p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Từ gợi nhớ</p>
          <p className="mt-3 text-lg font-extrabold text-on-surface">{current.meaningVi}</p>
          <p className="mt-1 text-sm text-on-surface-variant">{current.pinyin}</p>
          {current.characters.length > 1 && <p className="mt-2 text-xs font-bold text-primary">Chữ {characterIndex + 1}/{current.characters.length} · Viết đủ theo thứ tự</p>}
          <p className="mt-4 text-xs font-semibold text-on-surface-variant">{strokeProgress > 0 ? `${strokeProgress} nét đúng` : "Bắt đầu từ nét đầu tiên"}</p>
          {feedback && (
            <div className={`mt-3 rounded-2xl p-4 ${feedback.kind === "correct" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
              <p className="font-extrabold">{feedback.message}</p>
              {feedback.kind === "mistake" && <p className="mt-1 text-xs">Đã sai {mistakes} lần. Sau 3 lần sai ở cùng một nét, shadow gợi ý sẽ xuất hiện.</p>}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
