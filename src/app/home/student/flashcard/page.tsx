'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight, Zap, CheckCircle2, BookOpen } from 'lucide-react';

type LevelData = {
  level: number;
  label: string;
  sub: string;
  color: string;
  colorText: string;
  count: number;
};

type StatsData = {
  levels: LevelData[];
  totalLearned: number;
  totalVocab: number;
  newWords: number;
  overdueCount: number;
  newWordsPerSession: number;
  nextNewWords: number;
  masteryPercentage: number;
  byHsk: Record<string, { total: number; overdue: number; learned: number; mastery: number }>;
  newWordsByHsk: Record<string, number>;
  unlockedHskLevels: string[];
  classCount: number;
  taughtLessonCount: number;
};

const HSK_LEVELS = [
  { key: 'HSK1', label: 'HSK 1', color: 'text-green-600', dot: 'bg-green-500' },
  { key: 'HSK2', label: 'HSK 2', color: 'text-teal-600', dot: 'bg-teal-500' },
  { key: 'HSK3', label: 'HSK 3', color: 'text-blue-600', dot: 'bg-blue-500' },
  { key: 'HSK4', label: 'HSK 4', color: 'text-indigo-600', dot: 'bg-indigo-500' },
  { key: 'HSK5', label: 'HSK 5', color: 'text-purple-600', dot: 'bg-purple-500' },
  { key: 'HSK6', label: 'HSK 6', color: 'text-red-600', dot: 'bg-red-500' },
];

function MemoryBarChart({ levels, totalLearned }: { levels: LevelData[]; totalLearned: number }) {
  const maxCount = Math.max(...levels.map((level) => level.count), 1);

  return (
    <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-5">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-sm font-bold text-on-surface">Mức độ ghi nhớ</h3>
          <p className="text-xs text-on-surface-variant mt-0.5">Phân bố từ mới, từ đến hạn và các mức độ trí nhớ dài hạn</p>
        </div>
        <div className="flex items-center gap-1 text-xs text-on-surface-variant">
          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>insights</span>
          Spaced Repetition
        </div>
      </div>

      <div className="space-y-2.5">
        {levels.map((level) => {
          const pct = maxCount > 0 ? Math.round((level.count / maxCount) * 100) : 0;
          const isZero = level.count === 0;

          return (
            <div key={level.level} className="flex items-center gap-3">
              <div className="w-20 flex-shrink-0">
                <div className={`text-sm font-bold ${isZero ? 'text-on-surface/30' : level.colorText}`}>
                  {level.label}
                </div>
                <div className={`text-[10px] ${isZero ? 'text-on-surface/30' : 'text-on-surface-variant'}`}>
                  {level.sub}
                </div>
              </div>

              <div className="flex-1 h-7 bg-surface-container rounded-xl overflow-hidden relative">
                <div
                  className={`h-full rounded-xl transition-all duration-700 flex items-center px-3 ${level.color} ${isZero ? 'opacity-20' : ''}`}
                  style={{ width: `${Math.max(pct, isZero ? 0 : 4)}%` }}
                >
                  {pct >= 20 && (
                    <span className="text-white text-xs font-extrabold drop-shadow-sm whitespace-nowrap">
                      {level.count}
                    </span>
                  )}
                </div>
              </div>

              <div className={`w-8 text-right text-sm font-extrabold flex-shrink-0 ${isZero ? 'text-on-surface/30' : level.colorText}`}>
                {level.count}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-4 border-t border-outline-variant/20 flex items-center justify-between">
        <span className="text-xs text-on-surface-variant">Từ đã từng review</span>
        <span className="text-sm font-extrabold text-on-surface">{totalLearned} từ</span>
      </div>
    </div>
  );
}

function DailyTaskCard({ stats }: { stats: StatsData }) {
  const router = useRouter();
  const overdueCount = stats.overdueCount ?? stats.levels[1]?.count ?? 0;
  const newCount = stats.newWords;
  const nextNewWords = stats.nextNewWords;
  const masteryPct = stats.masteryPercentage;

  return (
    <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-5 text-white overflow-hidden relative">
      <div className="absolute right-0 top-0 text-[7rem] leading-none chinese-text font-bold text-white/[0.03] select-none pointer-events-none">
        学
      </div>

      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center">
          <Zap className="w-4 h-4 text-yellow-400" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-white">Phiên học hôm nay</h3>
          <p className="text-xs text-white/50">
            {new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-5">
        <div className="bg-white/10 rounded-xl p-3 text-center">
          <div className="text-2xl font-extrabold text-red-400">{overdueCount}</div>
          <div className="text-[10px] text-white/50 mt-0.5">Đến hạn ôn</div>
        </div>
        <div className="bg-white/10 rounded-xl p-3 text-center">
          <div className="text-2xl font-extrabold text-blue-400">{nextNewWords}</div>
          <div className="text-[10px] text-white/50 mt-0.5">Từ mới phiên này</div>
        </div>
        <div className="bg-white/10 rounded-xl p-3 text-center">
          <div className="text-2xl font-extrabold text-green-400">{masteryPct}%</div>
          <div className="text-[10px] text-white/50 mt-0.5">Đã thành thạo</div>
        </div>
      </div>

      <div className="mb-5">
        <div className="flex justify-between text-[10px] text-white/40 mb-1.5">
          <span>Mức thành thạo dài hạn</span>
          <span>{stats.totalLearned}/{stats.totalVocab} từ đã review</span>
        </div>
        <div className="h-2 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full transition-all"
            style={{ width: `${masteryPct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          onClick={() => router.push('/home/student/flashcard/all?tier=overdue')}
          disabled={overdueCount === 0}
          className="flex items-center justify-center gap-2 py-3 bg-red-500 hover:bg-red-400 disabled:bg-white/10 disabled:text-white/40 rounded-xl text-white font-bold text-sm transition-all"
        >
          <Zap className="w-4 h-4" />
          Ôn {overdueCount} từ đến hạn
        </button>
        <button
          onClick={() => router.push('/home/student/flashcard/all?tier=new')}
          disabled={nextNewWords === 0}
          className="flex items-center justify-center gap-2 py-3 bg-blue-500 hover:bg-blue-400 disabled:bg-white/10 disabled:text-white/40 rounded-xl text-white font-bold text-sm transition-all"
        >
          <BookOpen className="w-4 h-4" />
          Học {nextNewWords} từ mới
        </button>
      </div>

      {overdueCount === 0 && nextNewWords === 0 && (
        <div className="flex gap-2 mt-2">
          <button
            onClick={() => router.push('/home/student/flashcard/all?mode=reinforce')}
            className="w-full flex items-center justify-center gap-2 py-3 bg-white/10 hover:bg-white/20 rounded-xl text-white font-bold text-sm transition-all"
          >
            <CheckCircle2 className="w-4 h-4" />
            Ôn tự do để củng cố
          </button>
        </div>
      )}

      {newCount > nextNewWords && (
        <div className="flex gap-2 mt-2">
          <p className="w-full text-center text-xs text-white/50">
            Còn {newCount - nextNewWords} từ mới. Mỗi phiên chỉ mở tối đa {stats.newWordsPerSession} từ để tránh quá tải.
          </p>
        </div>
      )}
    </div>
  );
}

function HskBreakdown({ stats }: { stats: StatsData }) {
  const unlocked = new Set(stats.unlockedHskLevels ?? []);
  return (
    <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 overflow-hidden">
      <div className="px-5 py-4 border-b border-outline-variant/20">
        <h3 className="text-sm font-bold text-on-surface">Chi tiết từng cấp độ</h3>
      </div>
      {HSK_LEVELS.map((level, index) => {
        const data = stats.byHsk[level.key];
        const overdue = data?.overdue ?? 0;
        const total = data?.total ?? 0;
        const learned = data?.learned ?? 0;
        const mastery = data?.mastery ?? 0;
        const pct = total > 0 ? Math.round((learned / total) * 100) : 0;
        const disabled = !unlocked.has(level.key) || total === 0;
        const content = (
          <>
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${disabled ? 'bg-on-surface/20' : level.dot}`} />
            <span className={`text-sm font-bold w-14 ${disabled ? 'text-on-surface-variant/40' : level.color}`}>{level.label}</span>

            <div className="flex-1">
              <div className="h-1.5 bg-surface-container rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all ${disabled ? 'bg-on-surface/20' : level.dot}`} style={{ width: `${pct}%` }} />
              </div>
            </div>

            <span className="text-xs text-on-surface-variant w-14 text-right">
              {learned}/{total}
            </span>

            {disabled && (
              <span className="text-[10px] font-bold text-on-surface-variant/50 bg-surface-container px-1.5 py-0.5 rounded-full flex-shrink-0">
                chưa mở
              </span>
            )}

            {!disabled && mastery > 0 && (
              <span className="text-[10px] font-bold text-green-600 bg-green-50 dark:bg-green-900/30 px-1.5 py-0.5 rounded-full flex-shrink-0">
                {mastery} vững
              </span>
            )}

            {!disabled && overdue > 0 && (
              <span className="text-[10px] font-bold text-red-500 bg-red-50 dark:bg-red-900/30 px-1.5 py-0.5 rounded-full flex-shrink-0">
                {overdue} đến hạn
              </span>
            )}

            <ChevronRight className={`w-4 h-4 flex-shrink-0 ${disabled ? 'text-on-surface-variant/20' : 'text-on-surface-variant'}`} />
          </>
        );

        if (disabled) {
          return (
            <div
              key={level.key}
              className={`flex items-center gap-3 px-5 py-3.5 ${
                index > 0 ? 'border-t border-outline-variant/10' : ''
              }`}
            >
              {content}
            </div>
          );
        }

        return (
          <Link
            key={level.key}
            href={`/home/student/flashcard/${level.key}`}
            className={`flex items-center gap-3 px-5 py-3.5 hover:bg-surface-container transition-colors ${
              index > 0 ? 'border-t border-outline-variant/10' : ''
            }`}
          >
            {content}
          </Link>
        );
      })}
    </div>
  );
}

export default function FlashcardLibrary() {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/student/flashcard/stats')
      .then((response) => response.json())
      .then((data) => {
        if (cancelled) return;
        setStats(data);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-container flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen bg-surface-container flex flex-col items-center justify-center">
        <p className="text-on-surface-variant mb-4">Chúng mình chưa thể tải dữ liệu. Bạn thử lại nhé.</p>
        <button onClick={() => window.location.reload()} className="px-4 py-2 bg-primary text-on-primary rounded-xl font-bold">
          Thử lại
        </button>
      </div>
    );
  }

  if (stats.totalVocab === 0) {
    return (
      <div className="min-h-screen bg-surface-container flex flex-col items-center justify-center px-6">
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-8 max-w-md text-center">
          <span className="material-symbols-outlined text-5xl text-on-surface-variant/30 block mb-3">school</span>
          <h1 className="text-xl font-extrabold text-on-surface mb-2">Bạn chưa có từ vựng theo lớp nha.</h1>
          <p className="text-sm text-on-surface-variant">
            Flashcard chỉ mở các từ trong bài học mà giáo viên đã đánh dấu đã dạy cho lớp của bạn.
          </p>
          <Link href="/home/student" className="mt-5 inline-flex px-5 py-2.5 bg-primary text-on-primary rounded-xl font-bold">
            Về trang chủ
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-container">
      <div className="bg-surface-container-lowest border-b border-outline-variant/20 sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center gap-3">
          <Link href="/home/student" className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-surface-container transition-colors">
            <ChevronRight className="w-5 h-5 text-on-surface-variant rotate-180" />
          </Link>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <span className="material-symbols-outlined text-primary" style={{ fontSize: 20 }}>school</span>
            </div>
            <div>
              <h1 className="text-base font-extrabold text-on-surface">Thư viện từ vựng</h1>
              <p className="text-xs text-on-surface-variant">
                {stats.totalLearned}/{stats.totalVocab} từ đã review · {stats.taughtLessonCount} bài đã mở
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-6 space-y-5">
        <DailyTaskCard stats={stats} />
        {stats.levels.length > 0 && <MemoryBarChart levels={stats.levels} totalLearned={stats.totalLearned} />}
        <HskBreakdown stats={stats} />

        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-4">
          <h3 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-3">
            Giải thích cấp độ trí nhớ
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {[
              { color: 'bg-on-surface/20', text: 'text-on-surface', label: 'Từ mới', desc: 'Đã được giới thiệu nhưng chưa vào SRS' },
              { color: 'bg-red-500', text: 'text-red-600', label: 'Đến hạn', desc: 'Nên ôn ngay trong hôm nay' },
              { color: 'bg-orange-500', text: 'text-orange-600', label: '1 ngày', desc: 'Vừa ghi nhớ lần đầu' },
              { color: 'bg-amber-500', text: 'text-amber-700', label: '2-3 ngày', desc: 'Đang hình thành trí nhớ' },
              { color: 'bg-green-500', text: 'text-green-700', label: '1 tuần', desc: 'Đã khá vững' },
              { color: 'bg-blue-500', text: 'text-blue-700', label: '1 tháng+', desc: 'Trí nhớ dài hạn tốt' },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2">
                <div className={`w-2.5 h-2.5 rounded-sm ${item.color} flex-shrink-0`} />
                <div>
                  <span className={`text-xs font-bold ${item.text}`}>{item.label}</span>
                  <p className="text-[10px] text-on-surface-variant">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-5">
          <h3 className="text-sm font-bold text-on-surface mb-4">Cách hệ thống học hiệu quả hơn</h3>
          <div className="space-y-3">
            {[
              { icon: '🪜', title: 'Từ mới đi riêng một nhịp', desc: 'Từ vừa học trong lesson chưa bị đẩy ngay vào ôn đến hạn. Bạn chỉ bắt đầu SRS khi thực sự làm flashcard.' },
              { icon: '🎯', title: 'Độ chính xác tính theo lần đầu', desc: 'Nếu trả lời sai rồi làm lại đúng, kết quả vẫn ghi nhận đó là từ cần củng cố.' },
              { icon: '🔁', title: 'Từ sai sẽ quay lại cuối phiên', desc: 'Bạn gặp lại đúng từ yếu trong cùng một session, giúp sửa lỗi ngay khi trí nhớ còn nóng.' },
              { icon: '🧠', title: 'Mastery phản ánh trí nhớ dài hạn', desc: 'Chỉ những từ lên mức 1 tuần hoặc 1 tháng+ mới được tính là đã thành thạo.' },
            ].map((item) => (
              <div key={item.title} className="flex gap-3">
                <div className="w-8 h-8 rounded-xl bg-surface-container flex items-center justify-center flex-shrink-0 text-base">
                  {item.icon}
                </div>
                <div>
                  <p className="text-sm font-semibold text-on-surface">{item.title}</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
