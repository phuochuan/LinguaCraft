"use client";

import Link from "next/link";
import { useDashboard, type DashboardData } from "@/hooks/useDashboard";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { LevelIcon } from "@/components/LevelIcon";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function formatDeadline(iso: string) {
  const d = new Date(iso);
  const diffH = Math.round((d.getTime() - Date.now()) / 3600000);
  if (diffH < 24) return { day: "Hnay", date: "", urgent: true };
  return {
    day: ["CN","T2","T3","T4","T5","T6","T7"][d.getDay()],
    date: String(d.getDate()).padStart(2, "0"),
    urgent: false,
  };
}

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse bg-surface-container rounded-lg ${className}`} />;
}

// ─── Sidebar (desktop only) ───────────────────────────────────────────────────


// ─── Bottom nav (mobile only) ─────────────────────────────────────────────────


// ─── Topbar ───────────────────────────────────────────────────────────────────


// ─── Welcome Banner ───────────────────────────────────────────────────────────
function WelcomeBanner({ data }: { data: DashboardData | null }) {
  const xpEarned = data?.xpToday.earned ?? 0;
  const xpGoal   = data?.xpToday.goal   ?? 50;
  const pct      = Math.min(Math.round((xpEarned / xpGoal) * 100), 100);
  const streak   = data?.user.streakDays ?? 0;

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "buổi sáng";
    if (h < 18) return "buổi chiều";
    return "buổi tối";
  };

  return (
    <div className="bg-gradient-to-br from-primary/10 to-primary/5 rounded-2xl p-5 md:p-6 flex flex-col lg:flex-row gap-5 overflow-hidden relative border border-primary/15">
      {/* <div className="absolute right-32 top-0 text-[8rem] md:text-[10rem] chinese-text font-bold text-primary/[0.06] leading-none select-none pointer-events-none">学</div> */}

      <div className="flex-1">
        {data ? (
          <>
            <h2 className="text-lg md:text-xl font-extrabold text-primary mb-1">
              Chào {greeting()}, {data.user.name.split(" ").pop()}! 👋
            </h2>
            <p className="text-xs md:text-sm text-on-surface-variant leading-relaxed mb-4 max-w-sm">
              {pct >= 100
                ? `Tuyệt vời! Bạn đã đạt mục tiêu hôm nay. Chuỗi ${streak} ngày đang tiến!`
                : `Bạn đã hoàn thành ${pct}% mục tiêu hàng ngày. Chỉ còn một chút nữa để giữ chuỗi ${streak} ngày!`}
            </p>
          </>
        ) : (
          <>
            <Skeleton className="h-6 w-48 mb-2" />
            <Skeleton className="h-4 w-full max-w-xs mb-4" />
          </>
        )}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-on-surface-variant">XP hôm nay</span>
            <span className="text-xs font-bold text-primary">{xpEarned} / {xpGoal} XP</span>
          </div>
          <div className="h-2 bg-primary/10 rounded-full overflow-hidden">
            <div className="h-full bg-primary rounded-full transition-all duration-700" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {/* Continue lesson — full width on mobile, fixed width on lg */}
      {/* <div className="bg-white rounded-xl p-4 md:p-5 lg:w-60 flex-shrink-0 border border-outline-variant/20 shadow-sm">
        <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">Tiếp tục học tập</p>
        {lesson ? (
          <>
            <h3 className="font-bold text-on-surface mb-1 text-sm line-clamp-2">{lesson.title}</h3>
            {lesson.titleChinese && (
              <p className="chinese-text text-xl text-primary mb-0.5">{lesson.titleChinese}</p>
            )}
            {lesson.pinyin && (
              <p className="text-xs text-on-surface-variant mb-3">{lesson.pinyin}</p>
            )}
            <Link href={`/home/student/lessons/${lesson.id}`}
              className="flex items-center justify-center gap-2 w-full bg-primary text-on-primary font-bold text-sm py-2.5 rounded-xl hover:opacity-90 transition-all">
              Học ngay
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>arrow_forward</span>
            </Link>
          </>
        ) : data ? (
          <div className="text-center py-3">
            <p className="text-sm text-on-surface-variant mb-3">Bạn chưa có bài đang học nào nha.</p>
            <Link href="/home/student/courses"
              className="inline-flex items-center gap-1 bg-primary text-on-primary font-bold text-xs py-2 px-4 rounded-xl hover:opacity-90 transition-all">
              Bắt đầu học
              <span className="material-symbols-outlined" style={{ fontSize: 14 }}>arrow_forward</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-9 w-full mt-2" />
          </div>
        )}
      </div> */}
    </div>
  );
}

// ─── Today Focus ──────────────────────────────────────────────────────────────
function TodayFocusCard({ data }: { data: DashboardData | null }) {
  if (!data) {
    return (
      <div className="bg-surface-container-lowest rounded-2xl p-5 md:p-6 border border-outline-variant/10">
        <div className="flex items-center gap-4">
          <Skeleton className="w-12 h-12 rounded-2xl flex-shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
        </div>
      </div>
    );
  }

  const toneStyles: Record<DashboardData["todayFocus"]["tone"], {
    card: string;
    icon: string;
    label: string;
    button: string;
  }> = {
    urgent: {
      card: "border-error/20 bg-error/5",
      icon: "bg-error/10 text-error",
      label: "text-error",
      button: "bg-primary text-on-primary hover:brightness-110",
    },
    review: {
      card: "border-secondary/20 bg-secondary/5",
      icon: "bg-secondary/10 text-secondary",
      label: "text-secondary",
      button: "bg-secondary text-on-primary hover:brightness-110",
    },
    learn: {
      card: "border-primary/20 bg-primary/5",
      icon: "bg-primary/10 text-primary",
      label: "text-primary",
      button: "bg-primary text-on-primary hover:brightness-110",
    },
    practice: {
      card: "border-tertiary/20 bg-tertiary/5",
      icon: "bg-tertiary/10 text-tertiary",
      label: "text-tertiary",
      button: "bg-tertiary text-on-primary hover:brightness-110",
    },
  };

  const focus = data.todayFocus;
  const styles = toneStyles[focus.tone];

  return (
    <div className={`rounded-2xl p-5 md:p-6 border ${styles.card}`}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 ${styles.icon}`}>
          <span className="material-symbols-outlined" style={{ fontSize: 26, fontVariationSettings: "'FILL' 1" }}>
            {focus.icon}
          </span>
        </div>

        <div className="flex-1 min-w-0">
          <p className={`text-[11px] font-extrabold uppercase ${styles.label}`}>
            Việc nên làm hôm nay
          </p>
          <h3 className="text-base md:text-lg font-extrabold text-on-surface mt-1 break-words">
            {focus.title}
          </h3>
          <p className="text-xs md:text-sm text-on-surface-variant mt-1 break-words">
            {focus.subtitle}
          </p>
        </div>

        <Link
          href={focus.href}
          className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-all min-w-0 ${styles.button}`}
        >
          <span className="truncate">{focus.cta}</span>
          <span className="material-symbols-outlined flex-shrink-0" style={{ fontSize: 16 }}>arrow_forward</span>
        </Link>
      </div>
    </div>
  );
}

// ─── Stats ────────────────────────────────────────────────────────────────────
function StatsRow({ data }: { data: DashboardData | null }) {
  const stats = [
    { icon: "military_tech", label: "Tổng XP tích lũy", value: data?.user.xp.toLocaleString("vi-VN"),                 color: "text-secondary"  },
    { icon: "translate",   label: "Từ đã học",    value: data?.stats.wordsLearned.toLocaleString("vi-VN"),    color: "text-primary"    },
    { icon: "task_alt",    label: "Bài tập xong", value: data?.stats.assignmentsGraded,                       color: "text-secondary"  },
    { icon: "quiz",        label: "Điểm quiz TB", value: data?.stats.quizAvgScore,                            color: "text-tertiary"   },
    { icon: "leaderboard", label: "Hạng tổng",    value: data ? `#${data.stats.leaderboardRank} / ${data.stats.leaderboardTotal}` : undefined, color: "text-on-surface" },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 md:gap-4">
      {stats.map((s) => (
        <div key={s.label} className="bg-surface-container-lowest rounded-2xl p-4 md:p-5 border border-outline-variant/10">
          <span className={`material-symbols-outlined ${s.color} mb-2 md:mb-3 block`} style={{ fontSize: 22 }}>{s.icon}</span>
          <p className="text-xs text-on-surface-variant mb-1">{s.label}</p>
          {s.value !== undefined
            ? <p className="text-xl md:text-2xl font-extrabold text-on-surface">{s.value}</p>
            : <Skeleton className="h-7 w-14 mt-1" />}
        </div>
      ))}
    </div>
  );
}

// ─── Leaderboard ─────────────────────────────────────────────────────────────
type LeaderboardEntry = DashboardData["leaderboard"]["top"][number];

function getInitial(name: string) {
  return name.trim().split(/\s+/).pop()?.[0]?.toUpperCase() ?? "?";
}

function LeaderboardRow({ entry, compact = false }: { entry: LeaderboardEntry; compact?: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${
      entry.isCurrentUser ? "bg-primary/10 border border-primary/20" : "bg-surface-container/60"
    }`}>
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-sm font-extrabold ${
        entry.rank <= 3 ? "bg-tertiary/15 text-tertiary" : "bg-surface-container-high text-on-surface"
      }`}>
        #{entry.rank}
      </div>
      <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center flex-shrink-0 overflow-hidden text-sm font-bold">
        {entry.image
          ? <img src={entry.image} alt={`Ảnh đại diện ${entry.name}`} className="w-full h-full object-cover" />
          : getInitial(entry.name)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <p className="text-sm font-bold text-on-surface truncate">{entry.name}</p>
          <LevelIcon level={entry.level} size={17} />
          {entry.isCurrentUser && (
            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-primary text-on-primary flex-shrink-0">
              Bạn
            </span>
          )}
        </div>
        {!compact && (
          <p className="text-[11px] text-on-surface-variant truncate">Chuỗi {entry.streakDays} ngày</p>
        )}
      </div>
      <div className="text-right flex-shrink-0">
        <p className="text-sm font-extrabold text-on-surface">{entry.xp.toLocaleString("vi-VN")} XP</p>
        <p className="text-[11px] font-bold text-secondary">+{entry.xpToday.toLocaleString("vi-VN")} hôm nay</p>
      </div>
    </div>
  );
}

function LeaderboardSection({ data, onUpdated }: { data: DashboardData | null; onUpdated: () => void }) {
  const [nickname, setNickname] = useState("");
  const [saving, setSaving] = useState(false);
  const [preferenceError, setPreferenceError] = useState("");

  useEffect(() => {
    setNickname(data?.leaderboard.nickname ?? "");
  }, [data?.leaderboard.nickname]);

  async function saveNickname(value: string | null) {
    setSaving(true);
    setPreferenceError("");
    try {
      const response = await fetch("/api/student/leaderboard/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: value }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Chúng mình chưa thể cập nhật leaderboard. Bạn thử lại nhé.");
      if (value === null) setNickname("");
      onUpdated();
    } catch (error) {
      setPreferenceError(error instanceof Error ? error.message : "Chúng mình chưa thể cập nhật leaderboard. Bạn thử lại nhé.");
    } finally {
      setSaving(false);
    }
  }

  if (!data) {
    return (
      <div className="bg-surface-container-lowest rounded-2xl p-5 md:p-6 border border-outline-variant/10 space-y-3">
        <Skeleton className="h-5 w-36" />
        {[1,2,3].map((i) => <Skeleton key={i} className="h-14 w-full" />)}
      </div>
    );
  }

  const { top, me, currentUserInTop } = data.leaderboard;

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 md:p-6 border border-outline-variant/10">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="font-bold text-on-surface">Bảng xếp hạng</h3>
          <p className="text-xs text-on-surface-variant mt-0.5">Top 3 theo tổng XP.</p>
        </div>
        <span className="material-symbols-outlined text-primary" style={{ fontSize: 22, fontVariationSettings: "'FILL' 1" }}>
          leaderboard
        </span>
      </div>

      <div className="mb-4 rounded-2xl border border-primary/15 bg-primary/5 p-4">
        <p className="text-sm font-bold text-on-surface">
          {data.leaderboard.hasNickname
            ? `Nickname đang hiển thị: ${data.leaderboard.nickname}`
            : "Bạn có muốn hiển thị trên leaderboard với nickname là:"}
        </p>
        <p className="mt-1 text-xs text-on-surface-variant">
          Nickname sẽ được hiển thị thay cho tên thật của bạn trên leaderboard.
          {!data.leaderboard.eligible && " Bạn cần trên 100 XP để xuất hiện trong bảng xếp hạng nhé."}
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            maxLength={24}
            placeholder="Nhập nickname"
            aria-label="Nickname leaderboard"
            className="min-w-0 flex-1 rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface outline-none transition-colors focus:border-primary"
          />
          <button
            type="button"
            disabled={saving || !nickname.trim()}
            onClick={() => void saveNickname(nickname)}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Đang lưu..." : data.leaderboard.hasNickname ? "Cập nhật nickname" : "Lưu nickname"}
          </button>
          {data.leaderboard.hasNickname && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveNickname(null)}
              className="rounded-xl border border-outline-variant/30 px-4 py-2 text-sm font-bold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-50"
            >
              Xóa nickname
            </button>
          )}
        </div>
        {preferenceError && <p className="mt-2 text-xs font-semibold text-error">{preferenceError}</p>}
      </div>

      {top.length === 0 ? (
        <div className="text-center py-8">
          <span className="material-symbols-outlined text-4xl text-on-surface-variant/30 block mb-2">leaderboard</span>
          <p className="text-sm text-on-surface-variant">Chưa có dữ liệu xếp hạng nha.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {top.map((entry) => (
            <LeaderboardRow key={entry.id} entry={entry} />
          ))}
        </div>
      )}

      {!currentUserInTop && me && (
        <div className="mt-4 pt-4 border-t border-outline-variant/10">
          <p className="text-xs font-bold text-on-surface-variant uppercase mb-2">Vị trí của bạn</p>
          <LeaderboardRow entry={me} compact />
        </div>
      )}
    </div>
  );
}

function ClassLeaderboardSection({ data }: { data: DashboardData | null }) {
  if (!data) return <Skeleton className="h-48 w-full" />;
  if (!data.classLeaderboard) return null;

  const board = data.classLeaderboard;
  const levelLabel = board.hskLevel.replace("HSK", "HSK ");

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 md:p-6 border border-outline-variant/10">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="font-bold text-on-surface">Bảng xếp hạng {levelLabel}</h3>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Xếp hạng chung {board.classCount} lớp {levelLabel} · XP kiếm được từ khi tham gia lớp
          </p>
        </div>
        <span className="material-symbols-outlined text-secondary" style={{ fontSize: 22 }}>groups</span>
      </div>

      {board.me && (
        <div className="mb-4 grid grid-cols-2 gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Hạng của bạn</p>
            <p className="mt-1 text-xl font-extrabold text-primary">
              #{board.me.rank}
              <span className="ml-1 text-xs font-semibold text-on-surface-variant">/ {board.memberCount}</span>
            </p>
          </div>
          <div className="border-l border-outline-variant/20 pl-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">XP tại {levelLabel}</p>
            <p className="mt-1 text-xl font-extrabold text-on-surface">
              {board.me.xp.toLocaleString("vi-VN")} <span className="text-xs text-secondary">XP</span>
            </p>
          </div>
        </div>
      )}

      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-on-surface-variant">Top 3 {levelLabel}</p>
      <div className="space-y-2">
        {board.top.length === 0 && (
          <p className="py-6 text-center text-sm text-on-surface-variant">
            Chưa có học viên nào đủ điều kiện vào Top 3 nha.
          </p>
        )}
        {board.top.map((entry) => (
          <div key={entry.userId} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${
            entry.isCurrentUser ? "bg-primary/10 border border-primary/20" : "bg-surface-container/60"
          }`}>
            <div className="w-9 h-9 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center text-sm font-extrabold">
              #{entry.rank}
            </div>
            <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center flex-shrink-0 overflow-hidden text-sm font-bold">
              {entry.image
                ? <img src={entry.image} alt={`Ảnh đại diện ${entry.name}`} className="w-full h-full object-cover" />
                : getInitial(entry.name)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="text-sm font-bold text-on-surface truncate">
                  {entry.name}{entry.isCurrentUser ? " · Bạn" : ""}
                </p>
                <LevelIcon level={entry.level} size={17} />
              </div>
              <p className="text-[11px] text-on-surface-variant">Chuỗi {entry.streakDays} ngày</p>
            </div>
            <p className="text-sm font-extrabold text-on-surface">{entry.xp.toLocaleString("vi-VN")} XP</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Calendar ─────────────────────────────────────────────────────────────────
function CalendarSection({ data }: { data: DashboardData | null }) {
  const now     = new Date();
  const year    = now.getFullYear();
  const month   = now.getMonth();
  const today   = now.getDate();
  const daysInMonth  = new Date(year, month + 1, 0).getDate();
  const firstDay     = new Date(year, month, 1).getDay();
  const startOffset  = (firstDay + 6) % 7;

  const studiedDays = new Set(
    (data?.dailyActivity ?? [])
      .filter((a) => a.xpEarned > 0)
      .map((a) => new Date(a.date).getDate())
  );

  const cells: (number | null)[] = [
    ...Array(startOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const monthNames = ["Tháng 1","Tháng 2","Tháng 3","Tháng 4","Tháng 5","Tháng 6",
                      "Tháng 7","Tháng 8","Tháng 9","Tháng 10","Tháng 11","Tháng 12"];

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 md:p-6 border border-outline-variant/10">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-on-surface">Lịch học</h3>
        <span className="text-xs text-on-surface-variant">{monthNames[month]}, {year}</span>
      </div>

      <div className="grid grid-cols-7 mb-1">
        {["T2","T3","T4","T5","T6","T7","CN"].map((h) => (
          <div key={h} className="text-center text-xs font-semibold text-on-surface-variant py-1">{h}</div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {cells.map((d, i) => (
          <div key={i} className="flex items-center justify-center py-0.5">
            {d ? (
              <div className={`w-7 h-7 flex items-center justify-center rounded-full text-xs font-semibold transition-colors
                ${d === today        ? "bg-primary text-on-primary" :
                  studiedDays.has(d) ? "bg-primary/15 text-primary"  :
                  "text-on-surface"}`}>
                {d}
              </div>
            ) : <div className="w-7 h-7" />}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-4 text-xs text-on-surface-variant">
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-full bg-primary" /><span>Hôm nay</span></div>
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-full bg-primary/15" /><span>Đã học</span></div>
      </div>
    </div>
  );
}

// ─── Flashcard Review Section ─────────────────────────────────────────────────
type LevelData = {
  level: number;
  label: string;
  sub: string;
  color: string;
  colorText: string;
  count: number;
};

type FlashcardStats = {
  levels: LevelData[];
  totalLearned: number;
  totalVocab: number;
  newWords: number;
  masteryPercentage?: number;
  overdueCount?: number;
};

// 6 levels matching API response
const LEVEL_COLORS: Record<number, { bar: string; text: string; dot: string }> = {
  0: { bar: 'bg-gray-300',  text: 'text-gray-400',   dot: 'bg-gray-300'   },
  1: { bar: 'bg-red-500',   text: 'text-red-500',    dot: 'bg-red-500'    },
  2: { bar: 'bg-orange-500',text: 'text-orange-500',  dot: 'bg-orange-500' },
  3: { bar: 'bg-amber-500', text: 'text-amber-600',  dot: 'bg-amber-500'  },
  4: { bar: 'bg-green-500', text: 'text-green-600',  dot: 'bg-green-500'  },
  5: { bar: 'bg-blue-500',  text: 'text-blue-500',   dot: 'bg-blue-500'   },
};

function FlashcardSection() {
  const router = useRouter();
  const [stats, setStats] = useState<FlashcardStats | null>(null);

  useEffect(() => {
    fetch('/api/student/flashcard/stats')
      .then(r => r.json())
      .then(d => setStats(d))
      .catch(() => {});
  }, []);

  const levels = stats?.levels ?? [];
  const totalLearned = stats?.totalLearned ?? 0;
  const totalVocab   = stats?.totalVocab  ?? 0;
  const overdue      = stats?.overdueCount ?? stats?.levels.find(l => l.level === 1)?.count ?? 0;
  const masteryPct   = stats?.masteryPercentage ?? 0;
  const maxCount     = Math.max(...levels.map(l => l.count), 1);

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 border border-outline-variant/10">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-primary" style={{ fontSize: 20 }}>school</span>
          <h3 className="font-bold text-on-surface">Mức độ ghi nhớ</h3>
          {overdue > 0 && (
            <span className="text-xs font-bold text-white bg-red-500 px-2 py-0.5 rounded-full">
              {overdue} đến hạn
            </span>
          )}
        </div>
        <button
          onClick={() => router.push('/home/student/flashcard')}
          className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
        >
          Chi tiết
          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>chevron_right</span>
        </button>
      </div>

      {/* Horizontal bar chart */}
      <div className="space-y-2 mb-4">
        {levels.map((lvl) => {
          const c = LEVEL_COLORS[lvl.level] ?? LEVEL_COLORS[0];
          const pct = Math.max(Math.round((lvl.count / maxCount) * 100), lvl.count > 0 ? 4 : 0);

          return (
            <button
              key={lvl.level}
              onClick={() => router.push(`/home/student/flashcard/all`)}
              className="w-full flex items-center gap-2 group"
              title={`${lvl.label}: ${lvl.count} từ`}
            >
              {/* Label */}
              <div className={`w-14 text-right flex-shrink-0 ${c.text}`}>
                <div className="text-xs font-bold">{lvl.label}</div>
                <div className="text-[10px] opacity-60">{lvl.sub}</div>
              </div>

              {/* Bar */}
              <div className="flex-1 h-6 bg-surface-container rounded-lg overflow-hidden">
                <div
                  className={`h-full rounded-lg transition-all duration-500 group-hover:brightness-110 ${c.bar} ${
                    lvl.count === 0 ? 'opacity-20' : ''
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {/* Count */}
              <div className={`w-7 text-right text-xs font-extrabold flex-shrink-0 ${c.text}`}>
                {lvl.count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Progress + link */}
      <div className="flex items-center justify-between pt-3 border-t border-outline-variant/10">
        <span className="text-xs text-on-surface-variant">
          {totalLearned}/{totalVocab} từ đã review · {masteryPct}% thành thạo
        </span>
        <button
          onClick={() => router.push('/home/student/flashcard')}
          className="text-xs font-bold text-primary hover:underline flex items-center gap-0.5"
        >
          Xem thư viện
          <span className="material-symbols-outlined" style={{ fontSize: 12 }}>chevron_right</span>
        </button>
      </div>
    </div>
  );
}

// ─── Upcoming Assignments ─────────────────────────────────────────────────────
function UpcomingAssignments({ data }: { data: DashboardData | null }) {
  if (!data) {
    return (
      <div className="bg-surface-container-lowest rounded-2xl p-5 md:p-6 border border-outline-variant/10 space-y-3">
        <Skeleton className="h-5 w-36" />
        {[1,2,3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
      </div>
    );
  }

  return (
    <div className="bg-surface-container-lowest rounded-2xl p-5 md:p-6 border border-outline-variant/10">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-on-surface">Bài tập sắp tới</h3>
        <Link href="/home/student/assignments" className="text-xs font-semibold text-primary hover:underline">
          Xem tất cả
        </Link>
      </div>

      {data.upcomingAssignments.length === 0 ? (
        <div className="text-center py-8">
          <span className="material-symbols-outlined text-4xl text-on-surface-variant/30 block mb-2">assignment_turned_in</span>
          <p className="text-sm text-on-surface-variant">Bạn chưa có bài tập nào sắp tới nha.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.upcomingAssignments.map((a) => {
            const dl = formatDeadline(a.deadline);
            return (
              <div key={a.id}
                className="flex items-center gap-3 p-3 md:p-4 rounded-xl border border-outline-variant/10 hover:border-primary/20 transition-all">
                <div className={`w-11 h-11 md:w-12 md:h-12 rounded-xl flex flex-col items-center justify-center flex-shrink-0 font-bold text-center
                  ${dl.urgent ? "bg-error/10 text-error" : "bg-surface-container text-on-surface-variant"}`}>
                  {dl.urgent ? (
                    <span className="text-[10px] font-extrabold">Hnay</span>
                  ) : (
                    <>
                      <span className="text-[10px] leading-none">{dl.day}</span>
                      <span className="text-sm font-extrabold leading-none">{dl.date}</span>
                    </>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-on-surface truncate">{a.title}</p>
                  <p className="text-xs text-on-surface-variant mt-0.5 truncate">
                    {a.class.name} · {a._count.questions} câu
                  </p>
                </div>

                <Link href={`/home/student/assignments/${a.id}`}
                  className={`text-xs font-bold px-3 py-2 rounded-xl flex-shrink-0 transition-all whitespace-nowrap
                    ${dl.urgent
                      ? "bg-primary text-on-primary"
                      : "border border-outline-variant/40 text-on-surface hover:bg-surface-container"}`}>
                  {dl.urgent ? "Làm ngay" : "Xem"}
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function StudentDashboard() {
  const { data, error, refetch } = useDashboard();

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center">
          <span className="material-symbols-outlined text-4xl text-error block mb-2">error</span>
          <p className="text-on-surface-variant text-sm mb-4">{error}</p>
          <button onClick={() => window.location.reload()}
            className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-bold">
            Thử lại
          </button>
        </div>
      </div>
    );
  }

    return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-6">
      <WelcomeBanner data={data} />
      <TodayFocusCard data={data} />
      <StatsRow data={data} />
      <LeaderboardSection data={data} onUpdated={refetch} />
      <ClassLeaderboardSection data={data} />
      <FlashcardSection />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        <CalendarSection data={data} />
        <UpcomingAssignments data={data} />
      </div>
    </div>
  );
}
