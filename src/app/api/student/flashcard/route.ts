// src/app/api/student/flashcard/route.ts
import { NextRequest, NextResponse } from "next/server";
import type { Prisma, UserVocabulary, Vocabulary } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { addXP, updateStreak, XP_REWARDS } from "@/lib/xp";
import {
  bucketToLevel,
  buildNextReviewAt,
  classifyFlashcardBucket,
  FLASHCARD_LEVELS,
  FREE_REVIEW_WORDS_PER_SESSION,
  isCorrectRating,
  needsImmediateReview,
  NEW_WORDS_PER_SESSION,
  parseFlashcardRating,
  scheduleExistingFlashcard,
  scheduleNewFlashcard,
  selectFreeReviewWords,
  type FlashcardBucketName,
} from "@/lib/flashcard";
import { buildEligibleVocabularyWhere, getEligibleFlashcardVocabularyIds } from "@/lib/flashcard-server";
import { getVocabularyImageUrlMap } from "@/lib/vocabulary-images";
import { resolveMediaReferences } from "@/lib/media-storage";
import { toDateOnly } from "@/lib/date-only";

type Bucket = {
  overdue: FlashcardWord[];
  oneDay: FlashcardWord[];
  twoThreeDays: FlashcardWord[];
  oneWeek: FlashcardWord[];
  oneMonth: FlashcardWord[];
};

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
  contentType: string;
  wordType: string | null;
  hskLevel: string;
  timesCorrect: number;
  timesWrong: number;
  easeFactor: number;
  interval: number;
  nextReviewAt: string;
  needsReview: boolean;
  bucket: FlashcardBucketName;
};

function buildFlashcardWord(
  vocab: Vocabulary,
  userVocab: UserVocabulary | null,
  imageUrls: string[],
): FlashcardWord {
  const word = {
    id: vocab.id,
    hanzi: vocab.hanzi,
    pinyin: vocab.pinyin ?? "",
    hanViet: vocab.hanViet ?? "",
    meaningVi: vocab.meaningVi ?? "",
    exampleSentence: vocab.exampleSentence ?? null,
    examplePinyin: vocab.examplePinyin ?? null,
    exampleVi: vocab.exampleVi ?? null,
    audioUrl: vocab.audioUrl ?? null,
    imageUrls,
    contentType: vocab.contentType,
    wordType: vocab.wordType ?? null,
    hskLevel: vocab.hskLevel,
  };

  if (!userVocab) {
    return {
      ...word,
      timesCorrect: 0,
      timesWrong: 0,
      easeFactor: 2.5,
      interval: 0,
      nextReviewAt: new Date().toISOString(),
      needsReview: false,
      bucket: "new",
    };
  }

  const bucket = classifyFlashcardBucket(userVocab);
  return {
    ...word,
    timesCorrect: userVocab.timesCorrect,
    timesWrong: userVocab.timesWrong,
    easeFactor: userVocab.easeFactor,
    interval: userVocab.interval,
    nextReviewAt: userVocab.nextReviewAt.toISOString(),
    needsReview: needsImmediateReview(userVocab),
    bucket,
  };
}

export async function GET(req: NextRequest) {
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
  const hsk = req.nextUrl.searchParams.get("hsk");
  const isFreeReview = req.nextUrl.searchParams.get("mode") === "reinforce";
  const eligibleIds = await getEligibleFlashcardVocabularyIds(userId);
  const vocabWhere: Prisma.VocabularyWhereInput = buildEligibleVocabularyWhere(eligibleIds);
  if (hsk) vocabWhere.hskLevel = hsk as Vocabulary["hskLevel"];

  const vocabs = await prisma.vocabulary.findMany({
    where: vocabWhere,
    orderBy: { hanzi: "asc" },
  });

  if (vocabs.length === 0) {
    return NextResponse.json({
      words: [],
      levels: [],
      totalWords: 0,
      totalLearned: 0,
    });
  }

  const vocabIds = vocabs.map((vocab) => vocab.id);
  const [userVocabs, imageUrlMap] = await Promise.all([
    prisma.userVocabulary.findMany({
      where: { userId, vocabularyId: { in: vocabIds } },
    }),
    getVocabularyImageUrlMap(vocabIds),
  ]);
  const userVocabById = new Map(userVocabs.map((userVocab) => [userVocab.vocabularyId, userVocab]));

  const allWords = vocabs.map((vocab) => buildFlashcardWord(
    vocab,
    userVocabById.get(vocab.id) ?? null,
    imageUrlMap.get(vocab.id) ?? [],
  ));
  const reviewWordsOnly = allWords.filter((word) => word.bucket !== "new");
  const newWords = allWords.filter((word) => word.bucket === "new");

  const buckets = emptyBuckets();
  for (const word of reviewWordsOnly) {
    buckets[word.bucket].push(word);
  }

  const sortBucket = (words: FlashcardWord[]) =>
    words.sort((a, b) => {
      if (a.needsReview !== b.needsReview) return a.needsReview ? -1 : 1;
      if (b.timesWrong !== a.timesWrong) return b.timesWrong - a.timesWrong;
      return new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime();
    });

  for (const key of Object.keys(buckets) as (keyof Bucket)[]) {
    buckets[key] = sortBucket(buckets[key]);
  }

  const reviewWords = (["overdue", "oneDay", "twoThreeDays", "oneWeek", "oneMonth"] as const).flatMap(
    (key) => buckets[key]
  );
  const sessionNewWords = newWords.slice(0, NEW_WORDS_PER_SESSION);
  const orderedWords = isFreeReview
    ? selectFreeReviewWords(reviewWords)
    : [...reviewWords, ...sessionNewWords];

  const levelCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const word of allWords) {
    const level = bucketToLevel(word.bucket);
    levelCounts[level] = (levelCounts[level] ?? 0) + 1;
  }

  return NextResponse.json(await resolveMediaReferences({
    hsk,
    totalWords: orderedWords.length,
    totalEligibleWords: allWords.length,
    totalLearned: reviewWordsOnly.length,
    reviewWords: reviewWords.length,
    newWordsAvailable: newWords.length,
    newWordsIncluded: isFreeReview ? 0 : sessionNewWords.length,
    newWordsPerSession: NEW_WORDS_PER_SESSION,
    freeReviewWordsPerSession: FREE_REVIEW_WORDS_PER_SESSION,
    words: orderedWords,
    levels: FLASHCARD_LEVELS.map((level) => ({
      ...level,
      count: levelCounts[level.level] ?? 0,
    })),
  }));
}

export async function POST(req: NextRequest) {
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
  const body = (await req.json()) as { vocabId?: unknown; rating?: unknown; correct?: unknown; firstAttempt?: unknown };
  const { vocabId } = body;
  const rating = parseFlashcardRating(body);
  const firstAttempt = body.firstAttempt === true;

  if (typeof vocabId !== "string" || vocabId.length === 0) {
    return NextResponse.json({ error: "vocabId is required" }, { status: 400 });
  }
  if (!rating) {
    return NextResponse.json({ error: "rating must be again, hard, good, or easy" }, { status: 400 });
  }

  const eligibleIds = await getEligibleFlashcardVocabularyIds(userId);
  if (!eligibleIds.includes(vocabId)) {
    return NextResponse.json({ error: "Vocabulary not available for this learner" }, { status: 404 });
  }

  const allowedVocabulary = await prisma.vocabulary.findFirst({
    where: { id: vocabId },
    select: { id: true },
  });
  if (!allowedVocabulary) {
    return NextResponse.json({ error: "Vocabulary not available for this learner" }, { status: 404 });
  }

  const correct = isCorrectRating(rating);
  const xpEarned = correct
    ? XP_REWARDS.FLASHCARD_REVIEW + (firstAttempt ? XP_REWARDS.FLASHCARD_FIRST_TRY : 0)
    : 0;
  const existing = await prisma.userVocabulary.findUnique({
    where: { userId_vocabularyId: { userId, vocabularyId: vocabId } },
  });

  const awardProgress = async () => {
    if (xpEarned <= 0) return { newXP: null, newStreak: null };

    const newXP = await addXP(prisma, userId, xpEarned);
    const newStreak = await updateStreak(prisma, userId);
    const today = toDateOnly();
    await prisma.dailyActivity.upsert({
      where: { userId_date: { userId, date: today } },
      create: { userId, date: today, xpEarned: 0, wordsLearned: 1 },
      update: { wordsLearned: { increment: 1 } },
    });

    return { newXP, newStreak };
  };

  let interval: number;
  let easeFactor: number;

  if (existing && (existing.timesCorrect > 0 || existing.timesWrong > 0)) {
    ({ interval, easeFactor } = scheduleExistingFlashcard(existing, rating));
    const nextReviewAt = buildNextReviewAt(interval);

    await prisma.userVocabulary.update({
      where: { userId_vocabularyId: { userId, vocabularyId: vocabId } },
      data: {
        timesCorrect: correct ? { increment: 1 } : undefined,
        timesWrong: correct ? undefined : { increment: 1 },
        easeFactor,
        interval,
        nextReviewAt,
        lastSeenAt: new Date(),
      },
    });

    const { newXP, newStreak } = await awardProgress();

    return NextResponse.json({
      vocabId,
      correct,
      rating,
      xpEarned,
      newXP,
      newStreak,
      interval,
      easeFactor,
      nextReviewAt: nextReviewAt.toISOString(),
      bucket: classifyFlashcardBucket({
        timesCorrect: correct ? existing.timesCorrect + 1 : existing.timesCorrect,
        timesWrong: correct ? existing.timesWrong : existing.timesWrong + 1,
        interval,
        nextReviewAt,
      }),
    });
  }

  ({ interval, easeFactor } = scheduleNewFlashcard(rating));
  const nextReviewAt = buildNextReviewAt(interval);

  if (existing) {
    await prisma.userVocabulary.update({
      where: { userId_vocabularyId: { userId, vocabularyId: vocabId } },
      data: {
        timesCorrect: correct ? 1 : 0,
        timesWrong: correct ? 0 : 1,
        easeFactor,
        interval,
        nextReviewAt,
        lastSeenAt: new Date(),
      },
    });
  } else {
    await prisma.userVocabulary.create({
      data: {
        userId,
        vocabularyId: vocabId,
        timesCorrect: correct ? 1 : 0,
        timesWrong: correct ? 0 : 1,
        easeFactor,
        interval,
        nextReviewAt,
        lastSeenAt: new Date(),
      },
    });
  }

  const { newXP, newStreak } = await awardProgress();

  return NextResponse.json({
    vocabId,
    correct,
    rating,
    xpEarned,
    newXP,
    newStreak,
    interval,
    easeFactor,
    nextReviewAt: nextReviewAt.toISOString(),
    bucket: classifyFlashcardBucket({
      timesCorrect: correct ? 1 : 0,
      timesWrong: correct ? 0 : 1,
      interval,
      nextReviewAt,
    }),
  });
}

function emptyBuckets(): Bucket {
  return {
    overdue: [],
    oneDay: [],
    twoThreeDays: [],
    oneWeek: [],
    oneMonth: [],
  };
}
