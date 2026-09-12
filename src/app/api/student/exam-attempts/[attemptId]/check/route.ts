import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { publicAnswerSpec, scoreExamAnswer } from "@/lib/exam/answer";
import { prisma } from "@/lib/prisma";

const schema = z.object({ questionId: z.string().min(1) });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { attemptId } = await params;
  let input: z.infer<typeof schema>;
  try { input = schema.parse(await request.json()); }
  catch { return NextResponse.json({ error: "Question ID không hợp lệ" }, { status: 400 }); }
  const attempt = await prisma.examAttempt.findFirst({ where: { id: attemptId, userId: session.user.id, status: "IN_PROGRESS", mode: "LEARNING" } });
  if (!attempt) return NextResponse.json({ error: "Learning attempt không tồn tại" }, { status: 404 });
  const [question, answer] = await Promise.all([
    prisma.examQuestion.findFirst({ where: { id: input.questionId, revisionId: attempt.revisionId } }),
    prisma.examAttemptAnswer.findUnique({ where: { attemptId_questionId: { attemptId, questionId: input.questionId } } }),
  ]);
  if (!question || !answer) return NextResponse.json({ error: "Bạn chưa trả lời câu này" }, { status: 400 });
  const correct = scoreExamAnswer(question.questionType, question.answerSpec, answer.answer);
  await prisma.examAttemptAnswer.update({ where: { id: answer.id }, data: { isCorrect: correct, awardedPoints: correct ? 1 : 0, checkedAt: new Date() } });
  return NextResponse.json({ isCorrect: correct, correctAnswer: publicAnswerSpec(question.answerSpec), transcript: question.transcript, explanation: question.explanation });
}

