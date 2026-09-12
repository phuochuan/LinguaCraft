'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Clock, Volume2 } from 'lucide-react';

type Question = {
  id: string;
  hanzi: string;
  questionText: string;
  options: string[];
  audioUrl?: string | null;
  questionImageUrl?: string | null;
  type?: string;
  showHanzi?: boolean;
  showAudio?: boolean;
};

const QUESTION_TYPE_LABELS: Record<string, string> = {
  MULTIPLE_CHOICE: 'Chọn đáp án',
  FILL_BLANK: 'Điền từ',
  LISTENING: 'Nghe và chọn',
  TRANSLATION: 'Dịch nhanh',
};

async function playQuestionAudio(question: Question) {
  if (!question.audioUrl) return;
  try {
    await new Audio(question.audioUrl).play();
  } catch {
    alert('Chúng mình chưa thể phát âm thanh. Bạn tải lại trang rồi thử tiếp nhé.');
  }
}

export default function PracticeQuiz() {
  const { sessionId } = useParams() as { sessionId: string };
  const router = useRouter();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selected, setSelected] = useState<Record<string, string>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const stored = sessionStorage.getItem(`quiz_answers_${sessionId}`);
      return stored ? JSON.parse(stored) as Record<string, string> : {};
    } catch {
      return {};
    }
  });
  const [timeLeft, setTimeLeft] = useState(600);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState("");

  const hasSubmittedRef = useRef(false);
  const enteredQuestionAtRef = useRef(0);
  const timeByQuestionRef = useRef<Record<string, { timeMs: number }>>({});

  useEffect(() => {
    fetch(`/api/practice/${sessionId}`)
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Lỗi tải bài tập');
        return data;
      })
      .then(data => {
        if (data.status !== 'doing') {
          router.replace(`/home/student/quiz/${sessionId}/review`);
          return;
        }
        setQuestions(data.questions ?? []);
        setTimeLeft(data.remainingSeconds ?? 600);
        enteredQuestionAtRef.current = Date.now();
        setLoading(false);
      })
      .catch((error: Error) => setLoadError(error.message))
      .finally(() => setLoading(false));
  }, [router, sessionId]);

  const recordCurrentQuestionTime = useCallback(() => {
    const question = questions[currentIndex];
    if (!question) return;
    const elapsed = Math.max(0, Date.now() - enteredQuestionAtRef.current);
    const previous = timeByQuestionRef.current[question.id]?.timeMs ?? 0;
    timeByQuestionRef.current[question.id] = { timeMs: previous + elapsed };
    enteredQuestionAtRef.current = Date.now();
  }, [currentIndex, questions]);

  const submitAndGoToReview = useCallback(async () => {
    if (hasSubmittedRef.current || submitting) return;
    hasSubmittedRef.current = true;
    setSubmitting(true);
    recordCurrentQuestionTime();
    try {
      const res = await fetch(`/api/practice/${sessionId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: { ...selected, _meta: timeByQuestionRef.current } }),
      });
      const data = await res.json();
      if (!res.ok) {
        hasSubmittedRef.current = false;
        setSubmitting(false);
        alert(data.error ?? 'Chúng mình chưa thể nộp bài. Bạn thử lại nhé.');
        return;
      }
      sessionStorage.removeItem(`quiz_answers_${sessionId}`);
      sessionStorage.setItem(`quiz_result_${sessionId}`, JSON.stringify(data));
      router.push(`/home/student/quiz/${sessionId}/review`);
    } catch {
      hasSubmittedRef.current = false;
      setSubmitting(false);
      alert('Chúng mình chưa thể nộp bài. Bạn thử lại nhé.');
    }
  }, [recordCurrentQuestionTime, sessionId, selected, submitting, router]);

  useEffect(() => {
    if (timeLeft <= 0) {
      const t = setTimeout(() => void submitAndGoToReview(), 0);
      return () => clearTimeout(t);
    }
    const t = setInterval(() => setTimeLeft(prev => prev - 1), 1000);
    return () => clearInterval(t);
  }, [timeLeft, submitAndGoToReview]);

  const handleSelect = (qId: string, option: string) => {
    setSelected(prev => {
      const next = { ...prev, [qId]: option };
      sessionStorage.setItem(`quiz_answers_${sessionId}`, JSON.stringify(next));
      return next;
    });
  };

  const isLastQuestion = currentIndex === questions.length - 1;

  const handleLastQuestionAction = async () => {
    if (isLastQuestion) await submitAndGoToReview();
    else {
      recordCurrentQuestionTime();
      setCurrentIndex(i => i + 1);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-surface-container">
        <div className="w-12 h-12 border-[3px] border-primary border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-on-surface-variant text-lg">Đang tải câu hỏi...</p>
      </div>
    );
  }

  if (loadError || !questions.length) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-surface-container px-6">
        <p className="text-5xl mb-4">😕</p>
        <p className="text-on-surface-variant mb-6 text-center">{loadError || 'Phiên này chưa có câu hỏi nào nha.'}</p>
        <button onClick={() => router.push('/home/student')} className="px-6 py-3 bg-primary text-on-primary rounded-xl font-bold">
          Về trang chủ
        </button>
      </div>
    );
  }

  const q = questions[currentIndex];
  const isTimeCritical = timeLeft <= 30;

  return (
    <div className="fixed inset-0 bg-surface-container flex flex-col">

      {/* ── FOCUS HEADER ── */}
      <div className="bg-surface-container-lowest/80 backdrop-blur-md border-b border-outline-variant/20 flex-shrink-0">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">

          {/* Exit */}
          <button
            onClick={() => router.push('/home/student/quiz')}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-surface-container hover:bg-surface-container-high transition-colors flex-shrink-0"
            title="Thoát"
          >
            <span className="material-symbols-outlined text-on-surface" style={{ fontSize: 20 }}>close</span>
          </button>

          {/* Progress */}
          <div className="flex-1 min-w-0">
            <div className="text-xs sm:text-sm font-medium text-on-surface-variant">
              Câu {currentIndex + 1} / {questions.length}
            </div>
            <div className="mt-1.5 h-1.5 bg-surface-container-high rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-300"
                style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Timer */}
          <div className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl flex-shrink-0 transition-all ${
            isTimeCritical ? 'bg-error/10 ring-1 ring-error/30' : 'bg-surface-container'
          }`}>
            <Clock className={`w-4 h-4 ${isTimeCritical ? 'text-error animate-pulse' : 'text-tertiary'}`} />
            <span className={`font-mono text-base font-bold ${isTimeCritical ? 'text-error' : 'text-on-surface'}`}>
              {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}
            </span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 flex-1 flex flex-col">

        {/* ── QUESTION CARD ── */}
        <div className="bg-surface-container-lowest rounded-2xl sm:rounded-3xl p-4 sm:p-8 md:p-10 shadow-sm border border-outline-variant/20 mb-4">

          <div className="text-center mb-6 sm:mb-10">
            {/* IMAGE */}
            {q.questionImageUrl && (
              <div className="mb-4 sm:mb-5 flex justify-center">
                <img
                  src={q.questionImageUrl}
                  alt="Hình minh họa"
                  className="max-w-full max-h-32 sm:max-h-40 md:max-h-48 rounded-xl sm:rounded-2xl object-contain"
                />
              </div>
            )}

            {/* HANZI */}
            {q.showHanzi !== false && (
              <div className="text-[60px] sm:text-[80px] md:text-[100px] leading-none mb-3 sm:mb-5 font-serif text-on-surface select-none">
                {q.hanzi}
              </div>
            )}

            {/* AUDIO */}
            <button
              onClick={() => void playQuestionAudio(q)}
              className="inline-flex items-center gap-2 px-3 sm:px-5 py-2 mb-3 sm:mb-4 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors text-sm sm:text-base font-medium"
            >
              <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
              Nghe phát âm
            </button>

            {/* QUESTION TEXT */}
            <p className="text-base sm:text-xl text-on-surface-variant px-2">{q.questionText}</p>

            <span className="inline-block mt-2 sm:mt-3 px-2.5 sm:px-3 py-1 rounded-full bg-secondary/10 text-secondary text-xs sm:text-sm font-semibold">
              {QUESTION_TYPE_LABELS[q.type ?? 'MULTIPLE_CHOICE'] ?? 'Chọn đáp án'}
            </span>
          </div>

          {/* ── OPTIONS (MULTIPLE CHOICE) ── */}
          {q.type !== 'FILL_BLANK' && (
            <div className="space-y-2 sm:space-y-3">
              {q.options.map((opt, i) => {
                const letter = String.fromCharCode(65 + i);
                const cleanOpt = opt.replace(/^[A-D]\.\s*/, '');
                const chosen = selected[q.id] === cleanOpt;

                return (
                  <button
                    key={i}
                    onClick={() => handleSelect(q.id, cleanOpt)}
                    disabled={submitting}
                    className={`w-full text-left p-3 sm:p-4 md:p-5 rounded-xl sm:rounded-2xl border-2 text-sm sm:text-base md:text-lg transition-all ${
                      chosen
                        ? 'border-primary bg-primary/10 font-medium text-on-surface'
                        : 'border-outline-variant hover:border-primary/50 hover:bg-primary/5 text-on-surface'
                    } ${submitting ? 'pointer-events-none opacity-60' : ''}`}
                  >
                    <span className="font-bold mr-3 sm:mr-5 text-sm sm:text-base md:text-lg w-6 inline-block text-center">{letter}.</span>
                    <span className="break-words">{cleanOpt}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* ── FILL BLANK INPUT ── */}
          {q.type === 'FILL_BLANK' && (
            <div className="mt-2">
              <input
                type="text"
                placeholder="Nhập đáp án..."
                value={selected[q.id] ?? ''}
                onChange={e => handleSelect(q.id, e.target.value)}
                disabled={submitting}
                className="w-full p-4 sm:p-5 rounded-xl sm:rounded-2xl border-2 border-outline-variant focus:border-primary text-base sm:text-lg text-center focus:outline-none bg-surface-container-lowest text-on-surface placeholder:text-on-surface-variant/50"
                autoComplete="off"
              />
              <p className="text-center text-xs sm:text-sm text-secondary mt-2 font-medium">
                ✓ Đáp án sẽ được chấm đúng ngay
              </p>
            </div>
          )}
        </div>

        {/* ── NAVIGATION ── */}
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          <button
            onClick={() => {
              recordCurrentQuestionTime();
              setCurrentIndex(i => Math.max(0, i - 1));
            }}
            disabled={currentIndex === 0 || submitting}
            className="px-4 sm:px-6 py-3 sm:py-4 text-sm sm:text-base disabled:opacity-30 disabled:cursor-not-allowed text-on-surface-variant hover:text-on-surface"
          >
            ← Trước
          </button>

          {/* Hint */}
          <div className="flex flex-col items-center gap-1 text-center">
            {q.type === 'FILL_BLANK' && !selected[q.id] && (
              <p className="text-xs text-on-surface-variant">Nhập đáp án rồi bấm</p>
            )}
            {q.type !== 'FILL_BLANK' && !selected[q.id] && (
              <p className="text-xs text-on-surface-variant">Chưa chọn đáp án</p>
            )}
          </div>

          {/* Next / Submit */}
          {isLastQuestion ? (
            <button
              onClick={handleLastQuestionAction}
              disabled={submitting || !selected[q.id]}
              className="px-4 sm:px-8 py-3 sm:py-4 bg-secondary text-white rounded-xl sm:rounded-2xl text-sm sm:text-base font-semibold hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2 whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span className="hidden sm:inline">Đang nộp...</span>
                </>
              ) : (
                <>Nộp bài ✓</>
              )}
            </button>
          ) : (
            <button
              onClick={() => {
                if (!selected[q.id]) return;
                recordCurrentQuestionTime();
                setCurrentIndex(i => i + 1);
              }}
              disabled={submitting || (!selected[q.id] && q.type !== 'FILL_BLANK')}
              className="px-4 sm:px-8 py-3 sm:py-4 bg-primary text-white rounded-xl sm:rounded-2xl text-sm sm:text-base hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              Tiếp →
            </button>
          )}
        </div>

        {/* Progress dots */}
        <div className="flex items-center justify-center gap-1.5 mt-4 flex-wrap pb-2">
          {questions.map((qq, i) => (
            <div
              key={qq.id}
              className={`w-2 h-2 rounded-full transition-all ${
                i === currentIndex
                  ? 'w-4 bg-primary'
                  : selected[qq.id]
                    ? 'bg-secondary'
                    : 'bg-surface-container-high'
              }`}
            />
          ))}
        </div>
        </div>{/* end max-w-2xl */}
      </div>{/* end flex-1 overflow-y-auto */}
    </div>
  );
}
