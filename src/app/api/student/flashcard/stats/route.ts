// src/app/api/student/flashcard/stats/route.ts
import { NextResponse } from "next/server";
import type { HskLevel } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  bucketToLevel,
  calculateMasteryPercentage,
  classifyFlashcardBucket,
  FLASHCARD_LEVELS,
  NEW_WORDS_PER_SESSION,
} from "@/lib/flashcard";
import { buildEligibleVocabularyWhere, getStudentLearningScope } from "@/lib/flashcard-server";

const HSK_LEVELS: HskLevel[] = ["HSK1", "HSK2", "HSK3", "HSK4", "HSK5", "HSK6"];

export async function GET() {
  const authSession = await auth();
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: authSession.user.id },
    select: { id: true },
  });
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const userId = dbUser.id;
  const scope = await getStudentLearningScope(userId);
  const eligibleIds = scope.vocabularyIds;
  const eligibleVocab = await prisma.vocabulary.findMany({
    where: buildEligibleVocabularyWhere(eligibleIds),
    select: { id: true, hskLevel: true },
  });
  const eligibleVocabIds = eligibleVocab.map((vocab) => vocab.id);
  const totalVocab = eligibleVocab.length;

  const userVocabs = eligibleVocabIds.length > 0
    ? await prisma.userVocabulary.findMany({
        where: { userId, vocabularyId: { in: eligibleVocabIds } },
        include: { vocabulary: { select: { hskLevel: true } } },
      })
    : [];

  const levelCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const byHsk: Record<string, { total: number; overdue: number; learned: number; mastery: number }> = {};
  const reviewedIds = new Set<string>();

  for (const level of HSK_LEVELS) {
    byHsk[level] = { total: 0, overdue: 0, learned: 0, mastery: 0 };
  }

  for (const vocab of eligibleVocab) {
    byHsk[vocab.hskLevel].total++;
  }

  for (const userVocab of userVocabs) {
    const bucket = classifyFlashcardBucket(userVocab);
    const level = bucketToLevel(bucket);
    levelCounts[level] = (levelCounts[level] ?? 0) + 1;

    if (bucket !== "new") {
      reviewedIds.add(userVocab.vocabularyId);
      byHsk[userVocab.vocabulary.hskLevel].learned++;
    }
    if (bucket === "overdue") byHsk[userVocab.vocabulary.hskLevel].overdue++;
    if (level >= 4) byHsk[userVocab.vocabulary.hskLevel].mastery++;
  }

  levelCounts[0] = Math.max(0, totalVocab - reviewedIds.size);

  const newWordsByHsk: Record<string, number> = {};
  for (const level of HSK_LEVELS) {
    newWordsByHsk[level] = byHsk[level].total - byHsk[level].learned;
  }

  const totalLearned = reviewedIds.size;
  const newWords = levelCounts[0];
  const overdueCount = levelCounts[1] ?? 0;
  const masteryPercentage = calculateMasteryPercentage(levelCounts, totalVocab);

  return NextResponse.json({
    levels: FLASHCARD_LEVELS.map((level) => ({
      ...level,
      count: levelCounts[level.level] ?? 0,
    })),
    totalLearned,
    totalVocab,
    newWords,
    overdueCount,
    newWordsPerSession: NEW_WORDS_PER_SESSION,
    nextNewWords: Math.min(newWords, NEW_WORDS_PER_SESSION),
    masteryPercentage,
    byHsk,
    newWordsByHsk,
    unlockedHskLevels: scope.hskLevels,
    classCount: scope.classIds.length,
    taughtLessonCount: scope.taughtLessonIds.length,
  });
}
