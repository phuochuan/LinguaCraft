// src/hooks/useDashboard.ts
import { useCallback, useEffect, useState } from "react";

export interface DashboardData {
  user: {
    id: string;
    name: string;
    image: string | null;
    xp: number;
    level: string;
    streakDays: number;
    maxStreak: number;
    levelInfo: {
      current: { name: string; min: number; color: string };
      next:    { name: string; min: number; color: string } | null;
      progress: number;
    };
  };
  stats: {
    wordsLearned:      number;
    assignmentsGraded: number;
    quizAvgScore:      number;
    leaderboardRank:   number;
    leaderboardTotal:  number;
  };
  leaderboard: {
    hasNickname: boolean;
    eligible: boolean;
    nickname: string;
    top: {
      id: string;
      name: string;
      image: string | null;
      xp: number;
      xpToday: number;
      level: string;
      streakDays: number;
      rank: number;
      isCurrentUser: boolean;
    }[];
    me: {
      id: string;
      name: string;
      image: string | null;
      xp: number;
      xpToday: number;
      level: string;
      streakDays: number;
      rank: number;
      isCurrentUser: boolean;
    } | null;
    currentUserInTop: boolean;
  };
  classLeaderboard: {
    hskLevel: string;
    classCount: number;
    memberCount: number;
    top: {
      memberId: string;
      userId: string;
      name: string;
      image: string | null;
      level: string;
      streakDays: number;
      joinedAt: string;
      xp: number;
      rank: number;
      isCurrentUser: boolean;
    }[];
    me: {
      memberId: string;
      userId: string;
      name: string;
      image: string | null;
      level: string;
      streakDays: number;
      joinedAt: string;
      xp: number;
      rank: number;
      isCurrentUser: boolean;
    } | null;
    currentUserInTop: boolean;
  } | null;
  xpToday: { earned: number; goal: number };
  upcomingAssignments: {
    id: string;
    title: string;
    description: string | null;
    deadline: string;
    class: { name: string };
    _count: { questions: number };
  }[];
  dailyActivity: {
    date: string;
    xpEarned: number;
    wordsLearned: number;
  }[];
  continueLesson: {
    id: string;
    title: string;
    titleChinese: string | null;
    pinyin: string | null;
    chapter: { course: { title: string } };
  } | null;
  todayFocus: {
    kind: "assignment" | "flashcard" | "quiz";
    title: string;
    subtitle: string;
    cta: string;
    href: string;
    icon: string;
    tone: "urgent" | "review" | "learn" | "practice";
  };
  notifications: {
    id: string;
    type: string;
    title: string;
    body: string;
    link: string | null;
    createdAt: string;
  }[];
}

export function useDashboard() {
  const [data, setData]       = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function fetchDashboard() {
      try {
        const res = await fetch("/api/student/dashboard", { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to fetch dashboard");
        const json = await res.json();
        if (!cancelled) setData(json);
      } catch (err) {
        if (!cancelled) setError("Không thể tải dữ liệu");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchDashboard();
    return () => { cancelled = true; };
  }, [refreshKey]);

  async function markNotificationRead(notificationId: string) {
    const previousData = data;
    setData((current) => current
      ? {
          ...current,
          notifications: current.notifications.filter((notification) => notification.id !== notificationId),
        }
      : current,
    );

    try {
      const response = await fetch(`/api/student/notifications/${notificationId}/read`, {
        method: "PATCH",
      });
      if (!response.ok) throw new Error("Failed to mark notification as read");
    } catch {
      setData(previousData);
      throw new Error("Không thể đánh dấu thông báo đã đọc");
    }
  }

  const refetch = useCallback(() => {
    setLoading(true);
    setError(null);
    setRefreshKey((key) => key + 1);
  }, []);

  return { data, loading, error, markNotificationRead, refetch };
}
