import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { answerPayload } from "@/lib/exam/student";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ attemptId: string; questionId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { attemptId, questionId } = await params;
  let body: { answer?: unknown; timeSpentMs?: unknown; currentSectionId?: unknown; expectedVersion?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Đáp án không hợp lệ" }, { status: 400 }); }
  const answer = answerPayload(body.answer);
  if (answer === null) return NextResponse.json({ error: "Đáp án không hợp lệ" }, { status: 400 });

  const attempt = await prisma.examAttempt.findFirst({ where: { id: attemptId, userId: session.user.id, status: "IN_PROGRESS" } });
  if (!attempt) return NextResponse.json({ error: "Attempt đã kết thúc hoặc không tồn tại" }, { status: 409 });
  const question = await prisma.examQuestion.findFirst({ where: { id: questionId, revisionId: attempt.revisionId } });
  if (!question) return NextResponse.json({ error: "Câu hỏi không thuộc đề này" }, { status: 400 });
  if (Array.isArray(attempt.questionFilter) && !(attempt.questionFilter as unknown[]).includes(questionId)) {
    return NextResponse.json({ error: "Câu hỏi không thuộc lần luyện này" }, { status: 400 });
  }
  const expectedVersion = Number(body.expectedVersion);
  if (Number.isInteger(expectedVersion) && expectedVersion !== attempt.version) {
    return NextResponse.json({ error: "Attempt đã được cập nhật ở thiết bị khác", version: attempt.version }, { status: 409 });
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.examAttemptAnswer.upsert({
      where: { attemptId_questionId: { attemptId, questionId } },
      create: {
        attemptId, questionId, answer,
        timeSpentMs: Number.isFinite(Number(body.timeSpentMs)) ? Math.max(0, Math.min(86_400_000, Math.round(Number(body.timeSpentMs)))) : 0,
      },
      update: {
        answer,
        answeredAt: new Date(),
        timeSpentMs: Number.isFinite(Number(body.timeSpentMs)) ? Math.max(0, Math.min(86_400_000, Math.round(Number(body.timeSpentMs)))) : undefined,
        checkedAt: null,
        isCorrect: null,
        awardedPoints: null,
      },
    });
    return tx.examAttempt.update({
      where: { id: attempt.id },
      data: {
        currentQuestionId: questionId,
        currentSectionId: typeof body.currentSectionId === "string" ? body.currentSectionId : undefined,
        version: { increment: 1 },
      },
      select: { version: true, updatedAt: true },
    });
  });
  return NextResponse.json({ saved: true, version: result.version, updatedAt: result.updatedAt });
}

