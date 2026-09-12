'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Trophy, CheckCircle2, XCircle, CircleHelp, Sparkles, RotateCcw, Eye, EyeOff, Pencil } from 'lucide-react';
import { VocabularyAudioButton } from '@/components/VocabularyAudioButton';
import { HanziWritingPractice, getPracticeCharacters } from '@/components/HanziWritingPractice';

type FlashcardRating = 'again' | 'hard' | 'good' | 'easy';

type FlashcardWord = {
  id: string;
  hanzi: string;
  pinyin: string;
  hanViet: string;
  meaningVi: string;
  exampleSentence: string | null;
  examplePinyin: string | null;
  exampleVi: string | null;
  audioUrl: string | null;
  imageUrls: string[];
  contentType: 'WORD' | 'PHRASE' | 'SENTENCE' | 'GRAMMAR';
  wordType: string | null;
  hskLevel: string;
  timesCorrect: number;
  timesWrong: number;
  easeFactor: number;
  interval: number;
  nextReviewAt: string;
  needsReview: boolean;
  bucket: string;
};

type SessionResult = {
  total: number;
  completed: number;
  firstTryCorrect: number;
  retriedCount: number;
  accuracy: number;
  xpEarned: number;
  wrongWords: { id: string; hanzi: string; meaningVi: string }[];
};

type SessionState = {
  queue: FlashcardWord[];
  flipped: boolean;
  submitting: boolean;
  attemptsById: Record<string, number>;
  completedIds: string[];
  firstTryCorrectIds: string[];
  missedIds: string[];
  savedXpEarned: number;
};

type FlashcardSaveResult = {
  xpEarned?: number;
  newXP?: number | null;
  newStreak?: number | null;
};

const BUCKET_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  new: { label: 'Từ mới', color: 'text-gray-500', dot: 'bg-gray-400' },
  overdue: { label: 'Đến hạn', color: 'text-red-500', dot: 'bg-red-500' },
  oneDay: { label: '1 ngày', color: 'text-orange-500', dot: 'bg-orange-500' },
  twoThreeDays: { label: '2-3 ngày', color: 'text-amber-500', dot: 'bg-amber-500' },
  oneWeek: { label: '1 tuần', color: 'text-green-600', dot: 'bg-green-600' },
  oneMonth: { label: '1 tháng+', color: 'text-blue-600', dot: 'bg-blue-600' },
};

const WORD_TYPE_COLORS: Record<string, string> = {
  '名': 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300',
  '动': 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300',
  '形': 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300',
  '副': 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300',
  '数': 'bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300',
  '代': 'bg-pink-100 dark:bg-pink-900/40 text-pink-700 dark:text-pink-300',
  '介': 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300',
  '连': 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300',
  '助': 'bg-cyan-100 dark:bg-cyan-900/40 text-cyan-700 dark:text-cyan-300',
  '叹': 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300',
};

const CONTENT_TYPE_CONFIG: Record<FlashcardWord['contentType'], { label: string; className: string }> = {
  WORD: { label: 'Từ', className: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' },
  PHRASE: { label: 'Cụm từ', className: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  SENTENCE: { label: 'Câu', className: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' },
  GRAMMAR: { label: 'Ngữ pháp', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
};

function getContentTypeBadge(contentType: FlashcardWord['contentType']) {
  const config = CONTENT_TYPE_CONFIG[contentType];
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold ${config.className}`}>
      {config.label}
    </span>
  );
}

function getWordTypeBadge(wordType: string | null) {
  if (!wordType) return null;
  const clean = wordType.trim();
  const firstChar = clean[0] ?? '';
  const colorClass = WORD_TYPE_COLORS[firstChar] ?? 'bg-surface-container text-on-surface-variant';
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${colorClass}`}>
      {clean}
    </span>
  );
}

function getTierLabel(tier: string | null) {
  if (tier === 'overdue') return 'Phiên ôn đến hạn';
  if (tier === 'new') return 'Phiên từ mới';
  if (tier === 'oneDay') return 'Phiên 1 ngày';
  if (tier === 'twoThreeDays') return 'Phiên 2-3 ngày';
  if (tier === 'oneWeek') return 'Phiên 1 tuần';
  if (tier === 'oneMonth') return 'Phiên 1 tháng+';
  return 'Phiên tổng hợp';
}

function createInitialSession(queue: FlashcardWord[]): SessionState {
  return {
    queue,
    flipped: false,
    submitting: false,
    attemptsById: {},
    completedIds: [],
    firstTryCorrectIds: [],
    missedIds: [],
    savedXpEarned: 0,
  };
}

function buildSessionResult(sourceWords: FlashcardWord[], session: SessionState): SessionResult {
  const total = sourceWords.length;
  const completed = session.completedIds.length;
  const firstTryCorrect = session.firstTryCorrectIds.length;
  const retriedCount = session.missedIds.length;
  const accuracy = total > 0 ? Math.round((firstTryCorrect / total) * 100) : 0;
  const xpEarned = session.savedXpEarned;
  const wrongWordIds = new Set(session.missedIds);
  const wrongWords = sourceWords
    .filter((word) => wrongWordIds.has(word.id))
    .slice(0, 10)
    .map((word) => ({ id: word.id, hanzi: word.hanzi, meaningVi: word.meaningVi }));

  return {
    total,
    completed,
    firstTryCorrect,
    retriedCount,
    accuracy,
    xpEarned,
    wrongWords,
  };
}

function ResultScreen({ result, onRetry }: { result: SessionResult; onRetry: () => void }) {
  const tone =
    result.accuracy >= 80
      ? 'bg-gradient-to-b from-green-400 to-emerald-500'
      : result.accuracy >= 50
        ? 'bg-gradient-to-b from-blue-400 to-indigo-500'
        : 'bg-gradient-to-b from-amber-400 to-orange-500';

  return (
    <div className="min-h-screen bg-surface-container flex flex-col">
      <div className={`flex-1 flex flex-col items-center justify-center px-6 py-12 ${tone} text-white`}>
        <Trophy className="w-16 h-16 mb-4" />
        <h1 className="text-4xl font-extrabold mb-2">
          {result.accuracy >= 80 ? 'Xuất sắc!' : result.accuracy >= 50 ? 'Đúng hướng rồi' : 'Cần củng cố thêm'}
        </h1>
        <p className="text-white/80 text-lg mb-8">
          Hoàn tất {result.completed}/{result.total} từ trong phiên này
        </p>

        <div className="grid grid-cols-2 gap-4 w-full max-w-md mb-8">
          <div className="bg-white/15 rounded-2xl p-4 text-center">
            <div className="text-3xl font-extrabold">{result.accuracy}%</div>
            <div className="text-white/70 text-sm">Đúng ngay lần đầu</div>
          </div>
          <div className="bg-white/15 rounded-2xl p-4 text-center">
            <div className="text-3xl font-extrabold">{result.retriedCount}</div>
            <div className="text-white/70 text-sm">Từ phải làm lại</div>
          </div>
          <div className="bg-white/15 rounded-2xl p-4 text-center">
            <div className="text-3xl font-extrabold">+{result.xpEarned}</div>
            <div className="text-white/70 text-sm">XP nhận được</div>
          </div>
          <div className="bg-white/15 rounded-2xl p-4 text-center">
            <div className="text-3xl font-extrabold">{result.firstTryCorrect}/{result.total}</div>
            <div className="text-white/70 text-sm">Từ nhớ chắc</div>
          </div>
        </div>

        {result.wrongWords.length > 0 && (
          <div className="w-full max-w-sm bg-white/20 rounded-2xl p-4 mb-8">
            <p className="text-sm font-bold text-white/90 mb-3">Từ cần ôn lại:</p>
            <div className="space-y-2">
              {result.wrongWords.map((word) => (
                <div key={word.id} className="flex items-center gap-3 bg-white/10 rounded-xl px-4 py-2.5">
                  <span className="text-xl font-bold">{word.hanzi}</span>
                  <span className="text-white/80 text-sm flex-1">{word.meaningVi}</span>
                  <VocabularyAudioButton
                    vocabularyId={word.id}
                    initialAudioUrl={null}
                    className="w-7 h-7 rounded-full bg-white/20 text-white hover:bg-white/30"
                    iconClassName="text-[14px]"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-3 w-full max-w-sm">
          <button
            onClick={onRetry}
            className="flex-1 bg-white/20 hover:bg-white/30 text-white font-bold py-3.5 rounded-2xl transition-all"
          >
            Học lại phiên này
          </button>
          <Link
            href="/home/student/flashcard"
            className="flex-1 bg-white text-on-surface font-bold py-3.5 rounded-2xl text-center hover:bg-white/90 transition-all"
          >
            Thư viện
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function FlashcardPage() {
  const params = useParams<{ hskLevel: string }>();
  const searchParams = useSearchParams();

  const hskLevel = params.hskLevel === 'all' ? null : params.hskLevel;
  const startTier = searchParams.get('tier');
  const mode = searchParams.get('mode');

  const [sessionWords, setSessionWords] = useState<FlashcardWord[]>([]);
  const [session, setSession] = useState<SessionState>(createInitialSession([]));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [showPinyin, setShowPinyin] = useState(false);
  const [writingOpen, setWritingOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadWords() {
      setLoading(true);
      setError(null);

      try {
        const query = new URLSearchParams();
        if (hskLevel) query.set('hsk', hskLevel);
        if (mode === 'reinforce') query.set('mode', mode);
        const url = `/api/student/flashcard${query.size > 0 ? `?${query.toString()}` : ''}`;
        const response = await fetch(url, { cache: 'no-store' });
        const data = await response.json();

        if (cancelled) return;

        const fetchedWords: FlashcardWord[] = Array.isArray(data.words) ? data.words : [];
        if (fetchedWords.length === 0) {
          setSessionWords([]);
          setSession(createInitialSession([]));
          setError('Cấp độ này chưa có từ vựng để học nha.');
          setLoading(false);
          return;
        }

        const filteredWords = startTier
          ? fetchedWords.filter((word) => word.bucket === startTier)
          : fetchedWords;

        if (filteredWords.length === 0) {
          setSessionWords([]);
          setSession(createInitialSession([]));
          setError(`Hiện không có từ nào trong nhóm "${getTierLabel(startTier)}".`);
          setLoading(false);
          return;
        }

        setSessionWords(filteredWords);
        setSession(createInitialSession(filteredWords));
        setShowPinyin(false);
        setLoading(false);
      } catch {
        if (cancelled) return;
        setError('Chúng mình chưa thể tải từ vựng. Bạn thử lại nhé.');
        setLoading(false);
      }
    }

    void loadWords();
    return () => {
      cancelled = true;
    };
  }, [hskLevel, mode, startTier, retryKey]);

  const currentWord = session.queue[0] ?? null;
  const total = sessionWords.length;
  const completedCount = session.completedIds.length;
  const retriedCount = session.missedIds.length;
  const progress = total > 0 ? Math.round((completedCount / total) * 100) : 0;
  const currentNumber = Math.min(completedCount + 1, total);
  const bucket = currentWord ? BUCKET_CONFIG[currentWord.bucket] : null;
  const sessionResult =
    session.queue.length === 0 && sessionWords.length > 0
      ? buildSessionResult(sessionWords, session)
      : null;

  const postAnswer = useCallback(async (
    vocabId: string,
    rating: FlashcardRating,
    firstAttempt: boolean
  ): Promise<FlashcardSaveResult> => {
    const response = await fetch('/api/student/flashcard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vocabId, rating, firstAttempt }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error ?? 'Không lưu được kết quả flashcard');
    }
    return data;
  }, []);

  const handleRate = useCallback(async (rating: FlashcardRating) => {
    if (!currentWord || session.submitting) return;

    setSession((prev) => ({ ...prev, submitting: true }));
    let saveResult: FlashcardSaveResult;
    try {
      saveResult = await postAnswer(currentWord.id, rating, (session.attemptsById[currentWord.id] ?? 0) === 0);
    } catch (err) {
      setSession((prev) => ({ ...prev, submitting: false }));
      alert(err instanceof Error ? err.message : 'Không lưu được kết quả flashcard');
      return;
    }

    setSession((prev) => {
      const word = prev.queue[0];
      if (!word) return { ...prev, submitting: false };

      const nextAttempts = (prev.attemptsById[word.id] ?? 0) + 1;
      const attemptsById = { ...prev.attemptsById, [word.id]: nextAttempts };

      if (rating === 'again') {
        return {
          ...prev,
          queue: [...prev.queue.slice(1), word],
          flipped: false,
          submitting: false,
          attemptsById,
          savedXpEarned: prev.savedXpEarned + (saveResult.xpEarned ?? 0),
          missedIds: prev.missedIds.includes(word.id) ? prev.missedIds : [...prev.missedIds, word.id],
        };
      }

      return {
        ...prev,
        queue: prev.queue.slice(1),
        flipped: false,
        submitting: false,
        attemptsById,
        savedXpEarned: prev.savedXpEarned + (saveResult.xpEarned ?? 0),
        completedIds: prev.completedIds.includes(word.id) ? prev.completedIds : [...prev.completedIds, word.id],
        firstTryCorrectIds:
          nextAttempts === 1 && !prev.firstTryCorrectIds.includes(word.id)
            ? [...prev.firstTryCorrectIds, word.id]
            : prev.firstTryCorrectIds,
      };
    });
    setShowPinyin(false);
  }, [currentWord, postAnswer, session.attemptsById, session.submitting]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!currentWord || session.submitting || writingOpen) return;

      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        setSession((prev) => ({ ...prev, flipped: !prev.flipped }));
        return;
      }

      if (!session.flipped) return;
      if (event.key === 'ArrowLeft') void handleRate('again');
      if (event.key === 'ArrowDown') void handleRate('hard');
      if (event.key === 'ArrowRight') void handleRate('good');
      if (event.key === 'ArrowUp') void handleRate('easy');
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [currentWord, handleRate, session.flipped, session.submitting, writingOpen]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-container flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-[3px] border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-on-surface-variant">Đang tải flashcard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-surface-container flex flex-col items-center justify-center px-6">
        <p className="text-4xl mb-4">📭</p>
        <p className="text-on-surface-variant text-center mb-6">{error}</p>
        <Link href="/home/student/flashcard" className="px-6 py-3 bg-primary text-on-primary rounded-xl font-bold">
          Quay lại thư viện
        </Link>
      </div>
    );
  }

  if (sessionResult) {
    return (
      <ResultScreen
        result={sessionResult}
        onRetry={() => {
          setSession(createInitialSession([]));
          setSessionWords([]);
          setShowPinyin(false);
          setRetryKey((value) => value + 1);
        }}
      />
    );
  }

  if (!currentWord) return null;

  return (
    <div className="min-h-screen bg-surface-container flex flex-col">
      <div className="bg-surface-container-lowest/80 backdrop-blur-md border-b border-outline-variant/20 sticky top-0 z-30">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center gap-3">
          <Link
            href="/home/student/flashcard"
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-surface-container hover:bg-surface-container-high transition-colors flex-shrink-0"
            title="Thoát"
          >
            <ChevronLeft className="w-5 h-5 text-on-surface" />
          </Link>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs text-on-surface-variant truncate block">
                  {getTierLabel(startTier)} · {hskLevel ?? 'Tất cả'}
                </span>
                <span className="text-xs font-semibold text-on-surface truncate block">
                  Từ {currentNumber}/{total} · Hoàn tất {completedCount} · Làm lại {retriedCount}
                </span>
              </div>
              {bucket && (
                <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${bucket.color} bg-current/10 flex-shrink-0`}>
                  <div className={`w-1.5 h-1.5 rounded-full ${bucket.dot}`} />
                  {bucket.label}
                </div>
              )}
            </div>
            <div className="h-1.5 bg-surface-container rounded-full mt-1.5 overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-6 py-6">
        <div className="flex gap-1.5 mb-4 flex-wrap justify-center max-w-sm">
          {sessionWords.slice(0, 30).map((word) => {
            const isCompleted = session.completedIds.includes(word.id);
            const isCurrent = currentWord.id === word.id;
            const wasMissed = session.missedIds.includes(word.id);

            return (
              <div
                key={word.id}
                className={`h-2 rounded-full transition-all ${
                  isCurrent ? 'w-6 bg-primary' : isCompleted ? 'w-2 bg-green-500' : wasMissed ? 'w-2 bg-amber-500' : 'w-2 bg-surface-container'
                }`}
              />
            );
          })}
          {sessionWords.length > 30 && (
            <span className="text-xs text-on-surface-variant self-center">+{sessionWords.length - 30}</span>
          )}
        </div>

        <div className="mb-6 text-center">
          <p className="text-sm font-semibold text-on-surface">{getTierLabel(startTier)}</p>
          <p className="text-xs text-on-surface-variant">
            Accuracy chỉ tính theo lần trả lời đầu tiên. Từ sai sẽ quay lại cuối phiên.
          </p>
        </div>

        <div
          className="relative w-full max-w-sm cursor-pointer select-none"
          onClick={() => setSession((prev) => ({ ...prev, flipped: !prev.flipped }))}
          style={{ perspective: 1000 }}
        >
          <div
            key={currentWord.id}
            className="relative w-full transition-transform duration-500"
            style={{
              transformStyle: 'preserve-3d',
              transform: session.flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
              willChange: 'transform',
            }}
          >
            <div
              className={`bg-surface-container-lowest rounded-3xl shadow-lg border border-outline-variant/20 p-8 flex flex-col items-center justify-center ${currentWord.imageUrls[0] ? 'min-h-[420px]' : 'min-h-[320px]'}`}
              style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
            >
              <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
                {getContentTypeBadge(currentWord.contentType)}
                {getWordTypeBadge(currentWord.wordType)}
              </div>

              {currentWord.imageUrls[0] && (
                <img
                  src={currentWord.imageUrls[0]}
                  alt={`Minh hoạ ${currentWord.hanzi}`}
                  className="w-full max-w-[240px] h-36 object-cover rounded-2xl my-4 bg-surface-container border border-outline-variant/20"
                />
              )}

              <VocabularyAudioButton
                vocabularyId={currentWord.id}
                initialAudioUrl={currentWord.audioUrl}
                className="mb-3 w-10 h-10 rounded-full bg-primary/10 text-primary hover:bg-primary/20"
                iconClassName="text-[20px]"
              />

              <div className="text-center mb-4">
                <div className={`${currentWord.contentType === 'WORD' || currentWord.contentType === 'PHRASE' ? 'text-3xl' : 'text-2xl'} max-w-full whitespace-normal break-words font-bold text-on-surface leading-snug chinese-text mb-3`}>
                  {currentWord.hanzi}
                </div>
                {showPinyin && (
                  <div className="text-xl text-on-surface-variant italic mb-2">{currentWord.pinyin}</div>
                )}
                <button
                  type="button"
                  aria-pressed={showPinyin}
                  aria-label={showPinyin ? 'Ẩn pinyin' : 'Hiện pinyin'}
                  onClick={(event) => {
                    event.stopPropagation();
                    setShowPinyin((visible) => !visible);
                  }}
                  onKeyDown={(event) => event.stopPropagation()}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-primary bg-primary/10 hover:bg-primary/20 transition-colors"
                >
                  {showPinyin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  {showPinyin ? 'Ẩn pinyin' : 'Hiện pinyin'}
                </button>
              </div>

              <div className="mt-2 text-sm text-on-surface-variant flex items-center gap-1">
                <span>Bấm để lật</span>
                <span className="text-xs">[Space]</span>
              </div>
            </div>

            <div
              className={`bg-surface-container-lowest rounded-3xl shadow-lg border border-outline-variant/20 p-8 flex flex-col items-center justify-center ${currentWord.imageUrls[0] ? 'min-h-[420px]' : 'min-h-[320px]'} absolute inset-0`}
              style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
            >
              <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
                {getContentTypeBadge(currentWord.contentType)}
                {getWordTypeBadge(currentWord.wordType)}
              </div>

              <div className="text-center mb-4">
                <div className="text-3xl font-bold text-on-surface mb-2">{currentWord.meaningVi}</div>
                {currentWord.hanViet && currentWord.hanViet !== currentWord.meaningVi && (
                  <div className="text-base text-on-surface-variant italic">{currentWord.hanViet}</div>
                )}
              </div>

              {currentWord.exampleSentence && (
                <div className="text-center mt-2 px-4">
                  <div className="text-base text-on-surface chinese-text mb-1">{currentWord.exampleSentence}</div>
                  {currentWord.examplePinyin && (
                    <div className="text-sm text-on-surface-variant italic">{currentWord.examplePinyin}</div>
                  )}
                  {currentWord.exampleVi && (
                    <div className="text-sm text-on-surface-variant mt-1">{currentWord.exampleVi}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {currentWord.contentType === 'WORD' && getPracticeCharacters(currentWord.hanzi).length > 0 && (
          <button
            type="button"
            onClick={() => setWritingOpen(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-bold text-primary hover:bg-primary/20 transition-colors"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Luyện viết Hán tự
          </button>
        )}

        <div className="mt-8 w-full max-w-sm">
          {!session.flipped ? (
            <button
              onClick={() => setSession((prev) => ({ ...prev, flipped: true }))}
              className="w-full py-4 bg-primary text-on-primary rounded-2xl font-bold text-lg hover:brightness-110 transition-colors"
            >
              Xem đáp án
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => void handleRate('again')}
                disabled={session.submitting}
                className="flex flex-col items-center gap-1 py-4 bg-error/10 hover:bg-error/20 border-2 border-error/30 rounded-2xl text-error transition-all disabled:opacity-50"
              >
                <XCircle className="w-7 h-7" />
                <span className="font-bold text-sm">Sai</span>
                <span className="text-xs opacity-60">← Gặp lại cuối phiên</span>
              </button>

              <button
                onClick={() => void handleRate('hard')}
                disabled={session.submitting}
                className="flex flex-col items-center gap-1 py-4 bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 border-2 border-amber-200 dark:border-amber-700 rounded-2xl text-amber-600 dark:text-amber-300 transition-all disabled:opacity-50"
              >
                <CircleHelp className="w-7 h-7" />
                <span className="font-bold text-sm">Khó</span>
                <span className="text-xs opacity-60">↓ Nhớ nhưng chưa chắc</span>
              </button>

              <button
                onClick={() => void handleRate('good')}
                disabled={session.submitting}
                className="flex flex-col items-center gap-1 py-4 bg-secondary/10 hover:bg-secondary/20 border-2 border-secondary/30 rounded-2xl text-secondary transition-all disabled:opacity-50"
              >
                <CheckCircle2 className="w-7 h-7" />
                <span className="font-bold text-sm">Đúng</span>
                <span className="text-xs opacity-60">→ Ổn và tự nhớ ra</span>
              </button>

              <button
                onClick={() => void handleRate('easy')}
                disabled={session.submitting}
                className="flex flex-col items-center gap-1 py-4 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 border-2 border-blue-200 dark:border-blue-700 rounded-2xl text-blue-600 dark:text-blue-300 transition-all disabled:opacity-50"
              >
                <Sparkles className="w-7 h-7" />
                <span className="font-bold text-sm">Dễ</span>
                <span className="text-xs opacity-60">↑ Rất chắc</span>
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 text-center text-xs text-on-surface-variant">
          ← Sai · ↓ Khó · → Đúng · ↑ Dễ · [Space] lật card
        </div>

        <button
          onClick={() => setRetryKey((value) => value + 1)}
          className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Tải lại phiên này
        </button>
      </div>

      {currentWord.contentType === 'WORD' && (
        <HanziWritingPractice
          open={writingOpen}
          onClose={() => setWritingOpen(false)}
          vocabulary={currentWord}
        />
      )}
    </div>
  );
}
