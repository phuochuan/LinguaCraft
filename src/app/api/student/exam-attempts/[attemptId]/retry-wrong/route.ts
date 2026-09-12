import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { attemptId } = await params;
  const source = await prisma.examAttempt.findFirst({
    where: { id: attemptId, userId: session.user.id, status: "SUBMITTED" },
    include: { answers: { where: { isCorrect: false } } },
  });
  if (!source) return NextResponse.json({ error: "Result không tồn tại" }, { status: 404 });
  const questionIds = source.answers.map((answer) => answer.questionId);
  if (questionIds.length === 0) return NextResponse.json({ error: "Không có câu sai để luyện lại" }, { status: 400 });
  const attempt = await prisma.examAttempt.create({
    data: {
      examId: source.examId,
      revisionId: source.revisionId,
      userId: source.userId,
      mode: "LEARNING",
      retryOfAttemptId: source.id,
      questionFilter: questionIds,
    },
  });
  return NextResponse.json({ attemptId: attempt.id }, { status: 201 });
}

