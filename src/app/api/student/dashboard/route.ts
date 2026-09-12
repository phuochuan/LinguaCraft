import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getLevelFromXP } from "@/lib/xp";
import { classifyFlashcardBucket, NEW_WORDS_PER_SESSION } from "@/lib/flashcard";
import { buildEligibleVocabularyWhere, getEligibleFlashcardVocabularyIds } from "@/lib/flashcard-server";
import { getActiveClassIdsForUser } from "@/lib/class-active";
import { toDateOnly } from "@/lib/date-only";
import { resolveMediaReferences } from "@/lib/media-storage";
import {
  buildClassLeaderboard,
  getLeaderboardDisplayName,
  getHighestHskLevel,
  LEADERBOARD_MIN_EXCLUSIVE_XP,
  mergeClassLeaderboardMembersByUser,
} from "@/lib/class-leaderboard";

type TodayFocus = {
  kind: "assignment" | "flashcard" | "quiz";
  title: string;
  subtitle: string;
  cta: string;
  href: string;
  icon: string;
  tone: "urgent" | "review" | "learn" | "practice";
};

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Tìm user trong DB theo session user id
  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });

  if (!dbUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const userId = dbUser.id;

  try {
    // Group 1: user info + word count (parallel, lightweight)
    const [user, wordCount] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true, name: true, image: true, xp: true,
          level: true, streakDays: true, maxStreak: true,
          leaderboardNickname: true,
          profile: { select: { avatar: true } },
          dailyActivity: {
            where: { date: toDateOnly() },
            select: { xpEarned: true },
            take: 1,
          },
        },
      }),
      prisma.userVocabulary.count({ where: { userId } }),
    ]);
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    const eligibleForGlobalLeaderboard = user.xp > LEADERBOARD_MIN_EXCLUSIVE_XP;

    // Group 2: stats (sequential to avoid pool exhaustion with PgBouncer)
    const [assignmentStats, quizAvg, leaderboardRank, leaderboardTotal, topLeaderboardUsers] = await Promise.all([
      prisma.submission.aggregate({
        where: { userId, status: "GRADED" },
        _count: { id: true },
      }),
      prisma.quizSession.aggregate({
        where: {
          userId,
          createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        },
        _avg: { correctQ: true, totalQ: true },
      }),
      prisma.user.count({
        where: {
          role: "student",
          enabled: true,
          xp: { gt: user.xp },
        },
      }),
      prisma.user.count({
        where: {
          role: "student",
          enabled: true,
        },
      }),
      prisma.user.findMany({
        where: {
          role: "student",
          enabled: true,
          xp: { gt: LEADERBOARD_MIN_EXCLUSIVE_XP },
        },
        orderBy: [{ xp: "desc" }, { createdAt: "asc" }],
        take: 3,
        select: {
          id: true,
          name: true,
          leaderboardNickname: true,
          image: true,
          xp: true,
          level: true,
          streakDays: true,
          profile: { select: { avatar: true } },
          dailyActivity: {
            where: { date: toDateOnly() },
            select: { xpEarned: true },
            take: 1,
          },
        },
      }),
    ]);

    const now = new Date();
    const activeClassIds = await getActiveClassIdsForUser(userId);

    const currentStudentClasses = activeClassIds.length > 0
      ? await prisma.class.findMany({
          where: { id: { in: activeClassIds } },
          select: {
            course: { select: { hskLevel: true } },
          },
        })
      : [];
    const highestHskLevel = getHighestHskLevel(
      currentStudentClasses.map((studentClass) => studentClass.course?.hskLevel),
    );
    const levelClasses = highestHskLevel
      ? await prisma.class.findMany({
          where: {
            isActive: true,
            course: { hskLevel: highestHskLevel },
          },
          select: { id: true },
        })
      : [];
    const levelClassIds = levelClasses.map((studentClass) => studentClass.id);

    const activeLevelClassMembers = levelClassIds.length > 0
      ? await prisma.classMember.findMany({
          where: { classId: { in: levelClassIds } },
          select: {
            id: true,
            joinedAt: true,
            xpAtJoin: true,
            xpAtClose: true,
            classXp: true,
            user: {
              select: {
                id: true, name: true, image: true, xp: true, level: true, streakDays: true,
                leaderboardNickname: true,
                profile: { select: { avatar: true } },
              },
            },
          },
        })
      : [];

    // Group 3: content (sequential)
    const [upcomingAssignments, dailyActivity, notifications, eligibleIds] = await Promise.all([
      prisma.assignment.findMany({
        where: {
          classId: { in: activeClassIds },
          deadline: {
            gte: now,
            lte: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
          },
          submissions: {
            none: { userId, status: { in: ["SUBMITTED", "GRADED"] } },
          },
        },
        select: {
          id: true, title: true, description: true, deadline: true,
          class: { select: { name: true } },
          _count: { select: { questions: true } },
        },
        orderBy: { deadline: "asc" },
        take: 5,
      }),
      prisma.dailyActivity.findMany({
        where: {
          userId,
          date: {
            gte: toDateOnly(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
          },
        },
        select: { date: true, xpEarned: true, wordsLearned: true },
      }),
      prisma.notification.findMany({
        where: { userId, read: false },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true, type: true, title: true,
          body: true, link: true, createdAt: true,
        },
      }),
      getEligibleFlashcardVocabularyIds(userId),
    ]);

    const eligibleVocab = await prisma.vocabulary.findMany({
      where: buildEligibleVocabularyWhere(eligibleIds),
      select: { id: true },
    });
    const eligibleVocabIds = eligibleVocab.map((vocab) => vocab.id);
    const flashcardRecords = eligibleVocabIds.length > 0
      ? await prisma.userVocabulary.findMany({
          where: { userId, vocabularyId: { in: eligibleVocabIds } },
          select: {
            vocabularyId: true,
            timesCorrect: true,
            timesWrong: true,
            interval: true,
            nextReviewAt: true,
          },
        })
      : [];

    const reviewedIds = new Set<string>();
    let dueFlashcards = 0;
    for (const record of flashcardRecords) {
      const bucket = classifyFlashcardBucket(record);
      if (bucket !== "new") reviewedIds.add(record.vocabularyId);
      if (bucket === "overdue") dueFlashcards++;
    }
    const availableNewWords = Math.max(0, eligibleVocabIds.length - reviewedIds.size);
    const nextNewWords = Math.min(availableNewWords, NEW_WORDS_PER_SESSION);

    const quizAccuracy =
      quizAvg._avg.totalQ && quizAvg._avg.correctQ
        ? Math.round((quizAvg._avg.correctQ / quizAvg._avg.totalQ) * 100) / 10
        : 0;

    const today = toDateOnly();
    const todayActivity = dailyActivity.find(
      (d) => d.date.getTime() === today.getTime()
    );
    let previousGlobalXP: number | null = null;
    let previousGlobalRank = 0;
    const topEntries = topLeaderboardUsers.map((entry, index) => {
      const rank = previousGlobalXP === entry.xp ? previousGlobalRank : index + 1;
      previousGlobalXP = entry.xp;
      previousGlobalRank = rank;
      return {
        id: entry.id,
        name: getLeaderboardDisplayName(entry.name, entry.leaderboardNickname),
        image: entry.profile?.avatar ?? entry.image,
        xp: entry.xp,
        xpToday: entry.dailyActivity[0]?.xpEarned ?? 0,
        level: entry.level,
        streakDays: entry.streakDays,
        rank,
        isCurrentUser: entry.id === userId,
      };
    });
    const currentUserInTop = topEntries.some((entry) => entry.id === userId);
    const meEntry = eligibleForGlobalLeaderboard ? {
      id: user.id,
      name: getLeaderboardDisplayName(user.name, user.leaderboardNickname),
      image: user.profile?.avatar ?? user.image,
      xp: user.xp,
      xpToday: user.dailyActivity[0]?.xpEarned ?? 0,
      level: user.level,
      streakDays: user.streakDays,
      rank: leaderboardRank + 1,
      isCurrentUser: true,
    } : null;
    const levelMembers = mergeClassLeaderboardMembersByUser(
      activeLevelClassMembers.map((member) => ({
        ...member,
        user: {
          ...member.user,
          image: member.user.profile?.avatar ?? member.user.image,
        },
      })),
    );
    const classLeaderboard = highestHskLevel && levelMembers.length > 0
      ? (() => {
          const publicEntries = buildClassLeaderboard(levelMembers);
          const allEntries = buildClassLeaderboard(levelMembers, { includeAll: true });
          const top = publicEntries.slice(0, 3).map((entry) => ({
            ...entry,
            isCurrentUser: entry.userId === userId,
          }));
          const me = allEntries.find((entry) => entry.userId === userId);
          return {
            hskLevel: highestHskLevel,
            classCount: levelClassIds.length,
            memberCount: levelMembers.length,
            top,
            me: me ? { ...me, isCurrentUser: true } : null,
            currentUserInTop: top.some((entry) => entry.userId === userId),
          };
        })()
      : null;

    const urgentAssignment = upcomingAssignments.find(
      (assignment) => assignment.deadline.getTime() <= now.getTime() + 24 * 60 * 60 * 1000
    );

    const todayFocus: TodayFocus = urgentAssignment
      ? {
          kind: "assignment",
          title: urgentAssignment.title,
          subtitle: `${urgentAssignment.class.name} · Hạn trong 24 giờ · ${urgentAssignment._count.questions} câu`,
          cta: "Làm ngay",
          href: `/home/student/assignments/${urgentAssignment.id}`,
          icon: "assignment",
          tone: "urgent",
        }
      : dueFlashcards > 0
        ? {
            kind: "flashcard",
            title: "Ôn từ đang đến hạn",
            subtitle: `${dueFlashcards} từ cần ôn ngay để giữ nhịp ghi nhớ`,
            cta: "Ôn ngay",
            href: "/home/student/flashcard/all?tier=overdue",
            icon: "style",
            tone: "review",
          }
        : nextNewWords > 0
          ? {
              kind: "flashcard",
              title: "Mở thêm từ mới",
              subtitle: `${nextNewWords} từ mới sẵn sàng cho phiên học tiếp theo`,
              cta: "Học từ mới",
              href: "/home/student/flashcard/all?tier=new",
              icon: "style",
              tone: "learn",
            }
        : {
            kind: "quiz",
            title: "Luyện HSK nhanh",
            subtitle: "Làm một quiz ngắn để giữ đà học hôm nay",
            cta: "Luyện 5 phút",
            href: "/home/student/quiz",
            icon: "quiz",
            tone: "practice",
          };

    return NextResponse.json(await resolveMediaReferences({
      user: {
        ...user,
        image: user.profile?.avatar ?? user.image,
        levelInfo: getLevelFromXP(user.xp),
      },
      stats: {
        wordsLearned:      wordCount,
        assignmentsGraded: assignmentStats._count.id,
        quizAvgScore:      quizAccuracy,
        leaderboardRank:   leaderboardRank + 1,
        leaderboardTotal,
      },
      leaderboard: {
        hasNickname: Boolean(user.leaderboardNickname),
        eligible: user.xp > LEADERBOARD_MIN_EXCLUSIVE_XP,
        nickname: user.leaderboardNickname ?? "",
        top: topEntries,
        me: meEntry,
        currentUserInTop,
      },
      classLeaderboard,
      xpToday: {
        earned: todayActivity?.xpEarned ?? 0,
        goal:   50,
      },
      upcomingAssignments,
      dailyActivity: dailyActivity.map((d) => ({
        date:         d.date,
        xpEarned:     d.xpEarned,
        wordsLearned: d.wordsLearned,
      })),
      continueLesson: null,
      todayFocus,
      notifications,
    }));
  } catch (err) {
    console.error("[dashboard API error]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
