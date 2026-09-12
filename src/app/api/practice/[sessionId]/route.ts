// src/app/api/practice/[sessionId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { resolveMediaReferences } from "@/lib/media-storage";
import { isPersonalizedQuizQuestions } from "@/lib/personalized-quiz";

type StoredQuestion = {
  id: string;
  vocabId?: string;
  hanzi: string;
  pinyin?: string | null;
  questionText?: string;
  options?: string[];
  audioUrl?: string | null;
  questionImageUrl?: string | null;
  type?: string;
  showHanzi?: boolean;
  showAudio?: boolean;
};

function publicQuestion(question: StoredQuestion) {
  return {
    id: question.id,
    vocabId: question.vocabId ?? question.id,
    hanzi: question.hanzi,
    pinyin: question.pinyin ?? null,
    questionText: question.questionText ?? `Nghĩa của "${question.hanzi}" là gì?`,
    options: question.options ?? [],
    audioUrl: question.audioUrl ?? null,
    questionImageUrl: question.questionImageUrl ?? null,
    type: question.type ?? "MULTIPLE_CHOICE",
    showHanzi: question.showHanzi ?? true,
    showAudio: question.showAudio ?? true,
  };
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await params;
  const authSession = await auth();
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const session = await prisma.practiceSession.findUnique({
    where: { id: sessionId },
  });

  if (!session || session.userId !== authSession.user.id) {
    return NextResponse.json({ error: "Session không tồn tại" }, { status: 404 });
  }
  if (!isPersonalizedQuizQuestions(session.questions)) {
    return NextResponse.json({ error: "Session không tồn tại" }, { status: 404 });
  }

  if (session.status === "doing") {
    const remainingSeconds = Math.max(0, Math.floor((session.expiresAt.getTime() - Date.now()) / 1000));
    const questions = (Array.isArray(session.questions) ? session.questions : []) as StoredQuestion[];
    return NextResponse.json(await resolveMediaReferences({
      questions: questions.map(publicQuestion),
      remainingSeconds,
      status: "doing",
    }));
  }

  const user = await prisma.user.findUnique({
    where: { id: authSession.user.id },
    select: { xp: true, streakDays: true },
  });
  return NextResponse.json(await resolveMediaReferences({
    score: session.score ?? 0,
    correctCount: session.correctCount ?? 0,
    totalQuestions: session.totalQuestions ?? 0,
    xpEarned: session.xpEarned ?? 0,
    results: session.results ?? [],
    status: session.status,
    newXP: user?.xp ?? 0,
    newStreak: user?.streakDays ?? 0,
    expired: session.status === "expired",
  }));
}
