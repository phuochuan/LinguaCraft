// src/app/api/practice/[sessionId]/submit/route.ts
import type { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { toDateOnly } from "@/lib/date-only";
import {
  buildNextReviewAt,
  scheduleExistingFlashcard,
  scheduleNewFlashcard,
} from "@/lib/flashcard";
import { resolveMediaReferences } from "@/lib/media-storage";
import { isPersonalizedQuizQuestions } from "@/lib/personalized-quiz";
import { prisma } from "@/lib/prisma";
import { addXP, updateStreak, XP_REWARDS } from "@/lib/xp";

const SUBMIT_GRACE_MS = 5_000;

type StoredQuestion = {
  id: string;
  vocabId?: string;
  hanzi: string;
  pinyin?: string | null;
  meaningVi?: string | null;
  questionText?: string | null;
  question?: string | null;
  options?: string[] | null;
  audioUrl?: string | null;
  questionImageUrl?: string | null;
  explanation?: string | null;
  type?: string | null;
  answer?: string | null;
  correctAnswer?: string | null;
};

type QuizResult = {
  questionId: string;
  vocabId: string;
  hanzi: string;
  pinyin: string | null;
  meaningVi: string | null;
  questionText: string | null;
  options: string[] | null;
  audioUrl: string | null;
  questionImageUrl: string | null;
  explanation: string | null;
  type: string;
  userAnswer: string | null;
  correctAnswer: string | null;
  isCorrect: boolean;
};

type AnswerPayload = Record<string, unknown> & {
  _meta?: Record<string, { timeMs?: number }>;
};

function normalizeAnswer(value: unknown) {
  return String(value ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
}

function maxCorrectRun(results: QuizResult[]) {
  let current = 0;
  let max = 0;
  for (const result of results) {
    current = result.isCorrect ? current + 1 : 0;
    max = Math.max(max, current);
  }
  return max;
}

function parseAnswers(value: unknown): AnswerPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const answers = value as AnswerPayload;
  const answerEntries = Object.entries(answers).filter(([key]) => key !== "_meta");
  if (answerEntries.length > 100) return null;
  if (answerEntries.some(([, answer]) => typeof answer !== "string" || answer.length > 500)) return null;
  if (answers._meta !== undefined && (!answers._meta || typeof answers._meta !== "object" || Array.isArray(answers._meta))) {
    return null;
  }
  return answers;
}

function buildResults(questions: StoredQuestion[], answers: AnswerPayload): QuizResult[] {
  return questions.map((question) => {
    const userAnswer = normalizeAnswer(answers[question.id]);
    const correctAnswer = normalizeAnswer(question.answer ?? question.correctAnswer);
    return {
      questionId: question.id,
      vocabId: question.vocabId ?? question.id,
      hanzi: question.hanzi,
      pinyin: question.pinyin ?? null,
      meaningVi: question.meaningVi ?? null,
      questionText: question.questionText ?? question.question ?? null,
      options: question.options ?? null,
      audioUrl: question.audioUrl ?? null,
      questionImageUrl: question.questionImageUrl ?? null,
      explanation: question.explanation ?? null,
      type: question.type ?? "MULTIPLE_CHOICE",
      userAnswer: userAnswer || null,
      correctAnswer: correctAnswer || null,
      isCorrect: Boolean(correctAnswer) && userAnswer === correctAnswer,
    };
  });
}

async function updateVocabularyMemory(
  tx: Prisma.TransactionClient,
  userId: string,
  vocabId: string,
  correct: boolean,
  now: Date,
) {
  const existing = await tx.userVocabulary.findUnique({
    where: { userId_vocabularyId: { userId, vocabularyId: vocabId } },
  });

  if (!existing || (existing.timesCorrect === 0 && existing.timesWrong === 0)) {
    const schedule = scheduleNewFlashcard(correct ? "good" : "again");
    await tx.userVocabulary.upsert({
      where: { userId_vocabularyId: { userId, vocabularyId: vocabId } },
      create: {
        userId,
        vocabularyId: vocabId,
        timesCorrect: correct ? 1 : 0,
        timesWrong: correct ? 0 : 1,
        easeFactor: schedule.easeFactor,
        interval: schedule.interval,
        nextReviewAt: buildNextReviewAt(schedule.interval, now),
        lastSeenAt: now,
      },
      update: {
        timesCorrect: correct ? 1 : 0,
        timesWrong: correct ? 0 : 1,
        easeFactor: schedule.easeFactor,
        interval: schedule.interval,
        nextReviewAt: buildNextReviewAt(schedule.interval, now),
        lastSeenAt: now,
      },
    });
    return;
  }

  const { easeFactor, interval } = scheduleExistingFlashcard(
    existing,
    correct ? "good" : "again",
  );

  await tx.userVocabulary.update({
    where: { userId_vocabularyId: { userId, vocabularyId: vocabId } },
    data: {
      timesCorrect: correct ? { increment: 1 } : undefined,
      timesWrong: correct ? undefined : { increment: 1 },
      easeFactor,
      interval,
      nextReviewAt: buildNextReviewAt(interval, now),
      lastSeenAt: now,
    },
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { sessionId } = await params;
  const authSession = await auth();
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: authSession.user.id },
    select: { id: true },
  });
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu nộp bài không hợp lệ" }, { status: 400 });
  }
  const answers = parseAnswers((body as { answers?: unknown } | null)?.answers);
  if (!answers) return NextResponse.json({ error: "Đáp án không hợp lệ" }, { status: 400 });

  const session = await prisma.practiceSession.findUnique({ where: { id: sessionId } });
  if (!session || session.userId !== dbUser.id || !isPersonalizedQuizQuestions(session.questions)) {
    return NextResponse.json({ error: "Session không tồn tại" }, { status: 404 });
  }

  if (session.status !== "doing") {
    if (!Array.isArray(session.results) || session.results.length === 0) {
      return NextResponse.json({ error: "Session đã kết thúc" }, { status: 409 });
    }
    const user = await prisma.user.findUnique({
      where: { id: dbUser.id },
      select: { xp: true, streakDays: true },
    });
    const persistedResults = session.results as QuizResult[];
    return NextResponse.json(await resolveMediaReferences({
      score: session.score ?? 0,
      correctCount: session.correctCount ?? 0,
      total: session.totalQuestions ?? persistedResults.length,
      xpEarned: session.xpEarned ?? 0,
      streakBonus: 0,
      newXP: user?.xp ?? 0,
      newStreak: user?.streakDays ?? 0,
      accuracy: session.score ?? 0,
      results: persistedResults,
      weakWords: persistedResults.filter((result) => !result.isCorrect).map((result) => ({
        id: result.vocabId,
        hanzi: result.hanzi,
        correctAnswer: result.correctAnswer,
        userAnswer: result.userAnswer,
        audioUrl: result.audioUrl,
      })),
      status: session.status,
      expired: session.status === "expired",
    }));
  }

  const questions = session.questions as StoredQuestion[];
  const results = buildResults(questions, answers);
  const submittedAt = new Date();
  const expired = submittedAt.getTime() > session.expiresAt.getTime() + SUBMIT_GRACE_MS;
  const totalQ = results.length;
  const correctCount = results.filter((result) => result.isCorrect).length;
  const score = totalQ > 0 ? Math.round((correctCount / totalQ) * 100) : 0;
  const streakBonus = !expired && maxCorrectRun(results) >= 5 ? XP_REWARDS.QUIZ_STREAK_BONUS : 0;
  const xpEarned = expired ? 0 : correctCount * XP_REWARDS.QUIZ_CORRECT + streakBonus;
  const durationSec = Math.min(
    session.durationSelected * 60,
    Math.max(0, Math.floor((submittedAt.getTime() - session.createdAt.getTime()) / 1000)),
  );
  const existingVocabularyIds = new Set((await prisma.vocabulary.findMany({
    where: { id: { in: [...new Set(results.map((result) => result.vocabId))] } },
    select: { id: true },
  })).map((vocabulary) => vocabulary.id));

  const transactionResult = await prisma.$transaction(async (tx) => {
    const claimed = await tx.practiceSession.updateMany({
      where: { id: sessionId, userId: dbUser.id, status: "doing" },
      data: {
        status: expired ? "expired" : "submitted",
        score,
        correctCount,
        totalQuestions: totalQ,
        results,
        xpEarned,
      },
    });
    if (claimed.count !== 1) return null;

    await tx.quizSession.create({
      data: {
        userId: dbUser.id,
        mode: "quiz",
        source: `class-personalized:HSK${session.level}`,
        totalQ,
        correctQ: correctCount,
        xpEarned,
        durationSec,
        results: results.map((result) => {
          const rawTimeMs = answers._meta?.[result.questionId]?.timeMs;
          return {
            vocabId: result.vocabId,
            correct: result.isCorrect,
            timeMs: typeof rawTimeMs === "number" && Number.isFinite(rawTimeMs)
              ? Math.max(0, Math.round(rawTimeMs))
              : 0,
          };
        }),
      },
    });

    if (!expired) {
      for (const result of results) {
        if (!existingVocabularyIds.has(result.vocabId)) continue;
        await updateVocabularyMemory(tx, dbUser.id, result.vocabId, result.isCorrect, submittedAt);
      }
      const newXP = await addXP(tx, dbUser.id, xpEarned);
      const newStreak = await updateStreak(tx, dbUser.id);
      await tx.dailyActivity.upsert({
        where: { userId_date: { userId: dbUser.id, date: toDateOnly(submittedAt) } },
        create: { userId: dbUser.id, date: toDateOnly(submittedAt), xpEarned: 0, wordsLearned: correctCount },
        update: { wordsLearned: { increment: correctCount } },
      });
      return { newXP, newStreak };
    }

    const currentUser = await tx.user.findUnique({
      where: { id: dbUser.id },
      select: { xp: true, streakDays: true },
    });
    return { newXP: currentUser?.xp ?? 0, newStreak: currentUser?.streakDays ?? 0 };
  }, { timeout: 15_000 });

  if (!transactionResult) {
    return NextResponse.json({ error: "Session vừa được nộp ở một thiết bị khác" }, { status: 409 });
  }

  const weakWords = results.filter((result) => !result.isCorrect).map((result) => ({
    id: result.vocabId,
    hanzi: result.hanzi,
    correctAnswer: result.correctAnswer,
    userAnswer: result.userAnswer,
    audioUrl: result.audioUrl,
  }));

  return NextResponse.json(await resolveMediaReferences({
    score,
    correctCount,
    total: totalQ,
    xpEarned,
    streakBonus,
    newXP: transactionResult.newXP,
    newStreak: transactionResult.newStreak,
    accuracy: score,
    results,
    weakWords,
    status: expired ? "expired" : "submitted",
    expired,
  }));
}
