import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { scoreExamAnswer } from "@/lib/exam/answer";
import { attemptQuestionIds, getAttemptForUser, publicAttemptPayload } from "@/lib/exam/student";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { attemptId } = await params;
  const attempt = await getAttemptForUser(attemptId, session.user.id);
  if (!attempt) return NextResponse.json({ error: "Attempt không tồn tại" }, { status: 404 });
  if (attempt.status === "SUBMITTED") return NextResponse.json(await publicAttemptPayload(attempt, true));
  if (attempt.status !== "IN_PROGRESS") return NextResponse.json({ error: "Attempt đã kết thúc" }, { status: 409 });

  const allQuestions = attempt.revision.sections.flatMap((section) => section.parts.flatMap((part) => part.questions));
  const allowedIds = new Set(attemptQuestionIds(attempt, allQuestions.map((question) => question.id)));
  const questions = allQuestions.filter((question) => allowedIds.has(question.id));
  const answers = new Map(attempt.answers.map((answer) => [answer.questionId, answer]));
  const results = questions.map((question) => {
    const answer = answers.get(question.id);
    const isCorrect = answer ? scoreExamAnswer(question.questionType, question.answerSpec, answer.answer) : false;
    return { questionId: question.id, sectionId: question.sectionId, isCorrect };
  });
  const correctCount = results.filter((result) => result.isCorrect).length;
  const totalQuestions = results.length;
  const score = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 10_000) / 100 : 0;
  const sectionScores = attempt.revision.sections.map((section) => {
    const sectionResults = results.filter((result) => result.sectionId === section.id);
    return { section: section.type, correct: sectionResults.filter((result) => result.isCorrect).length, total: sectionResults.length };
  });

  const claimed = await prisma.$transaction(async (tx) => {
    const update = await tx.examAttempt.updateMany({
      where: { id: attempt.id, userId: session.user.id, status: "IN_PROGRESS" },
      data: { status: "SUBMITTED", score, correctCount, totalQuestions, sectionScores: sectionScores as Prisma.InputJsonValue, submittedAt: new Date(), version: { increment: 1 } },
    });
    if (update.count !== 1) return false;
    for (const result of results) {
      await tx.examAttemptAnswer.upsert({
        where: { attemptId_questionId: { attemptId: attempt.id, questionId: result.questionId } },
        create: { attemptId: attempt.id, questionId: result.questionId, answer: "", isCorrect: false, awardedPoints: 0 },
        update: { isCorrect: result.isCorrect, awardedPoints: result.isCorrect ? 1 : 0, checkedAt: new Date() },
      });
    }
    return true;
  }, { timeout: 20_000 });
  if (!claimed) {
    const current = await getAttemptForUser(attempt.id, session.user.id);
    if (current?.status === "SUBMITTED") return NextResponse.json(await publicAttemptPayload(current, true));
    return NextResponse.json({ error: "Attempt vừa được cập nhật ở thiết bị khác" }, { status: 409 });
  }
  const completed = await getAttemptForUser(attempt.id, session.user.id);
  return NextResponse.json(await publicAttemptPayload(completed!, true));
}

