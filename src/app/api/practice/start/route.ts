// src/app/api/practice/start/route.ts
import { NextRequest, NextResponse } from "next/server";
import type { HskLevel, Vocabulary } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getStudentLearningScope } from "@/lib/flashcard-server";
import { getVocabularyImageUrlMap } from "@/lib/vocabulary-images";
import { resolveMediaReferences } from "@/lib/media-storage";
import { ensureVocabularyAudio } from "@/lib/vocabulary-audio";
import {
  PERSONALIZED_QUIZ_KIND,
  isPersonalizedQuizQuestions,
  selectAiQuestionsForVocabulary,
  selectPersonalizedVocabulary,
  SUPPORTED_PERSONALIZED_AI_QUESTION_TYPES,
  type PersonalizedAiQuestionType,
  type NormalizedAiQuestion,
} from "@/lib/personalized-quiz";

type QuizQuestion = {
  id: string;
  vocabId: string;
  hanzi: string;
  pinyin: string | null;
  meaningVi: string;
  questionText: string;
  options: string[];
  answer: string;
  audioUrl: string | null;
  questionImageUrl: string | null;
  explanation: string | null;
  type: PersonalizedAiQuestionType;
  quizKind: typeof PERSONALIZED_QUIZ_KIND;
  questionSource: "approved-ai" | "meaning";
  showHanzi: boolean;
  showAudio: boolean;
};

const LEVEL_MAP = ["HSK1", "HSK2", "HSK3", "HSK4", "HSK5", "HSK6"] as const;
const AUDIO_GENERATION_CONCURRENCY = 4;

function learningItemLabel(vocab: Vocabulary): string {
  if (vocab.contentType === "GRAMMAR") return "cấu trúc ngữ pháp";
  if (vocab.contentType === "SENTENCE") return "câu";
  if (vocab.contentType === "PHRASE") return "cụm từ";
  return "từ";
}

function shuffle<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

function hskLevelToNumber(level: HskLevel) {
  return Number(level.replace("HSK", ""));
}

function levelToHsk(level: number): HskLevel | null {
  return LEVEL_MAP[level - 1] ?? null;
}

function questionLimit(durationMinutes: number) {
  if (durationMinutes <= 5) return 10;
  if (durationMinutes <= 10) return 12;
  return 15;
}

async function ensureQuizVocabularyAudio(vocabulary: Vocabulary[]): Promise<Vocabulary[]> {
  const withAudio = vocabulary.map((item) => ({ ...item }));
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < withAudio.length) {
      const index = nextIndex++;
      const item = withAudio[index];
      if (item.audioUrl?.trim()) continue;
      const result = await ensureVocabularyAudio(item.id);
      if (!result.url.trim()) throw new Error("AUDIO_GENERATION_FAILED");
      item.audioUrl = result.url;
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(AUDIO_GENERATION_CONCURRENCY, withAudio.length) },
      () => worker(),
    ),
  );
  return withAudio;
}

function buildMeaningQuestion(
  vocab: Vocabulary,
  distractors: Vocabulary[],
  imageUrls: string[],
): QuizQuestion {
  const correct = vocab.meaningVi;
  const itemLabel = learningItemLabel(vocab);
  const eligibleDistractors = distractors.filter((item) => item.id !== vocab.id && item.meaningVi !== correct);
  const distractorOptions = [
    ...eligibleDistractors.filter((item) => item.contentType === vocab.contentType),
    ...eligibleDistractors.filter((item) => item.contentType !== vocab.contentType),
  ].map((item) => item.meaningVi).filter(Boolean);
  const options = shuffle([...new Set([correct, ...shuffle(distractorOptions).slice(0, 3)])]);

  return {
    id: vocab.id,
    vocabId: vocab.id,
    hanzi: vocab.hanzi,
    pinyin: vocab.pinyin,
    meaningVi: vocab.meaningVi,
    questionText: vocab.contentType === "GRAMMAR"
      ? `Cấu trúc "${vocab.hanzi}" được dùng như thế nào?`
      : `Nghĩa của ${itemLabel} "${vocab.hanzi}" là gì?`,
    options: shuffle(options.slice(0, 4)),
    answer: correct,
    audioUrl: vocab.audioUrl,
    questionImageUrl: imageUrls[0] ?? null,
    explanation: `${vocab.hanzi} (${vocab.pinyin}) — ${vocab.meaningVi}.`,
    type: "MULTIPLE_CHOICE",
    quizKind: PERSONALIZED_QUIZ_KIND,
    questionSource: "meaning",
    showHanzi: true,
    showAudio: true,
  };
}

function buildAiQuestion(
  vocab: Vocabulary,
  aiQuestion: NormalizedAiQuestion,
  imageUrls: string[],
): QuizQuestion {
  const aiImageUrl = aiQuestion.imageUrl?.trim() || null;
  return {
    id: aiQuestion.id,
    vocabId: vocab.id,
    hanzi: vocab.hanzi,
    pinyin: vocab.pinyin,
    meaningVi: vocab.meaningVi,
    questionText: aiQuestion.questionText,
    options: shuffle(aiQuestion.options),
    answer: aiQuestion.correctAnswer,
    audioUrl: vocab.audioUrl,
    questionImageUrl: aiImageUrl ?? imageUrls[0] ?? null,
    explanation: aiQuestion.explanation?.trim() || null,
    type: aiQuestion.type as PersonalizedAiQuestionType,
    quizKind: PERSONALIZED_QUIZ_KIND,
    questionSource: "approved-ai",
    // Extra hints can reveal answers for questions that ask for the Hanzi or pronunciation.
    showHanzi: false,
    showAudio: true,
  };
}

async function getAuthedUserId() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
  return dbUser?.id ?? null;
}

export async function GET() {
  const userId = await getAuthedUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const scope = await getStudentLearningScope(userId);
  const unlockedNumbers = new Set(scope.hskLevels.map(hskLevelToNumber));
  const eligibleVocab = scope.vocabularyIds.length > 0
    ? await prisma.vocabulary.findMany({
        where: { id: { in: scope.vocabularyIds } },
        select: { id: true, hskLevel: true },
      })
    : [];

  const wordCountByLevel = new Map<number, number>();
  for (const vocab of eligibleVocab) {
    const level = hskLevelToNumber(vocab.hskLevel);
    wordCountByLevel.set(level, (wordCountByLevel.get(level) ?? 0) + 1);
  }

  const levels = LEVEL_MAP.map((hskLevel, index) => {
    const level = index + 1;
    return {
      level,
      hskLevel,
      unlocked: unlockedNumbers.has(level),
      wordCount: wordCountByLevel.get(level) ?? 0,
    };
  });

  const defaultLevel =
    levels.find((item) => item.unlocked && item.wordCount > 0)?.level ??
    levels.find((item) => item.unlocked)?.level ??
    1;

  return NextResponse.json(await resolveMediaReferences({
    levels,
    defaultLevel,
    classCount: scope.classIds.length,
    taughtLessonCount: scope.taughtLessonIds.length,
  }));
}

export async function POST(req: NextRequest) {
  const userId = await getAuthedUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const durationMinutes = Number(body.durationMinutes);
  const level = Number(body.level ?? 1);

  if (![5, 10, 15].includes(durationMinutes)) {
    return NextResponse.json({ error: "Thời gian phải là 5, 10 hoặc 15 phút" }, { status: 400 });
  }

  const hskLevel = levelToHsk(level);
  if (!hskLevel) {
    return NextResponse.json({ error: "Trình độ HSK không hợp lệ" }, { status: 400 });
  }

  const scope = await getStudentLearningScope(userId);
  const unlockedLevels = new Set(scope.hskLevels.map(hskLevelToNumber));
  if (!unlockedLevels.has(level)) {
    return NextResponse.json(
      { error: "Trình độ này chưa mở cho lớp học của bạn" },
      { status: 403 }
    );
  }

  const targetVocabs = scope.vocabularyIds.length > 0
    ? await prisma.vocabulary.findMany({
        where: { id: { in: scope.vocabularyIds }, hskLevel },
        orderBy: { hanzi: "asc" },
      })
    : [];

  if (targetVocabs.length === 0) {
    return NextResponse.json(
      { error: "Chưa có từ đã học trong trình độ này để luyện quiz" },
      { status: 400 }
    );
  }

  const [progressRows, sameLevelDistractors] = await Promise.all([
    prisma.userVocabulary.findMany({
      where: { userId, vocabularyId: { in: targetVocabs.map((vocab) => vocab.id) } },
      select: {
        vocabularyId: true,
        timesCorrect: true,
        timesWrong: true,
        nextReviewAt: true,
        lastSeenAt: true,
      },
    }),
    prisma.vocabulary.findMany({
      where: { hskLevel },
      orderBy: { hanzi: "asc" },
      take: 500,
    }),
  ]);

  const distinctMeanings = new Set(sameLevelDistractors.map((vocab) => vocab.meaningVi));
  const fallbackDistractors = distinctMeanings.size >= 4
    ? []
    : await prisma.vocabulary.findMany({
        where: { hskLevel: { not: hskLevel } },
        orderBy: { hanzi: "asc" },
        take: 100,
      });
  const distractors = [...sameLevelDistractors, ...fallbackDistractors];

  const selectedWithoutGuaranteedAudio = selectPersonalizedVocabulary(
    targetVocabs,
    progressRows,
    questionLimit(durationMinutes),
  );
  let selected: Vocabulary[];
  try {
    selected = await ensureQuizVocabularyAudio(selectedWithoutGuaranteedAudio);
  } catch (error) {
    console.error("[personalized-quiz-audio] Unable to prepare required audio", error);
    return NextResponse.json(
      { error: "Không thể chuẩn bị đầy đủ audio cho bài quiz. Vui lòng thử lại sau." },
      { status: 502 },
    );
  }
  const selectedIds = selected.map((vocab) => vocab.id);
  const [imageUrlMap, approvedAiQuestions] = await Promise.all([
    getVocabularyImageUrlMap(selectedIds),
    prisma.aiQuestion.findMany({
      where: {
        vocabularyId: { in: selectedIds },
        status: "approved",
        type: { in: [...SUPPORTED_PERSONALIZED_AI_QUESTION_TYPES] },
      },
      select: {
        id: true,
        vocabularyId: true,
        type: true,
        questionText: true,
        correctAnswer: true,
        options: true,
        explanation: true,
        imageUrl: true,
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  const aiQuestionByVocabularyId = selectAiQuestionsForVocabulary(
    selectedIds,
    approvedAiQuestions,
  );
  const questions = selected.map((vocab) => {
    const imageUrls = imageUrlMap.get(vocab.id) ?? [];
    const aiQuestion = aiQuestionByVocabularyId.get(vocab.id);
    return aiQuestion
      ? buildAiQuestion(vocab, aiQuestion, imageUrls)
      : buildMeaningQuestion(vocab, distractors, imageUrls);
  });

  const existingSessions = await prisma.practiceSession.findMany({
    where: { userId, status: "doing" },
    select: { id: true, questions: true },
  });
  const previousPersonalizedIds = existingSessions
    .filter((session) => isPersonalizedQuizQuestions(session.questions))
    .map((session) => session.id);

  const sessionDb = await prisma.$transaction(async (tx) => {
    if (previousPersonalizedIds.length > 0) {
      await tx.practiceSession.updateMany({
        where: { id: { in: previousPersonalizedIds }, userId, status: "doing" },
        data: { status: "expired" },
      });
    }

    return tx.practiceSession.create({
      data: {
        userId,
        level,
        durationSelected: durationMinutes,
        expiresAt: new Date(Date.now() + durationMinutes * 60 * 1000),
        questions,
        status: "doing",
      },
    });
  });

  return NextResponse.json(await resolveMediaReferences({
    sessionId: sessionDb.id,
    questions: questions.map((question) => ({
      id: question.id,
      vocabId: question.vocabId,
      hanzi: question.hanzi,
      pinyin: question.pinyin,
      questionText: question.questionText,
      options: question.options,
      audioUrl: question.audioUrl,
      questionImageUrl: question.questionImageUrl,
      showHanzi: question.showHanzi,
      showAudio: question.showAudio,
      type: question.type,
    })),
  }));
}
