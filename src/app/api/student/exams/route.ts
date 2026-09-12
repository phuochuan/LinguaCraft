import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getStudentHighestActiveHskLevel } from "@/lib/exam/access";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const level = await getStudentHighestActiveHskLevel(session.user.id);
  if (!level) return NextResponse.json({ exams: [], eligibleLevel: null });
  const exams = await prisma.exam.findMany({
    where: {
      publishedRevisionId: { not: null },
      hskLevel: level,
    },
    orderBy: { updatedAt: "desc" },
    include: {
      publishedRevision: { include: { _count: { select: { questions: true } } } },
      attempts: { where: { userId: session.user.id }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  return NextResponse.json({ eligibleLevel: level, exams: exams.map((exam) => ({
    id: exam.id,
    name: exam.name,
    level: exam.hskLevel,
    questionCount: exam.publishedRevision?._count.questions ?? 0,
    latestAttempt: exam.attempts[0] ? {
      id: exam.attempts[0].id,
      status: exam.attempts[0].status,
      score: exam.attempts[0].score,
      currentQuestionId: exam.attempts[0].currentQuestionId,
    } : null,
  })) });
}
