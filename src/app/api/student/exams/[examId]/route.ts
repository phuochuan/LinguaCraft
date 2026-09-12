import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getStudentHighestActiveHskLevel } from "@/lib/exam/access";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ examId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId } = await params;
  const eligibleLevel = await getStudentHighestActiveHskLevel(session.user.id);
  if (!eligibleLevel) return NextResponse.json({ error: "Bạn chưa tham gia lớp HSK đang hoạt động" }, { status: 403 });
  const exam = await prisma.exam.findFirst({
    where: { id: examId, hskLevel: eligibleLevel, publishedRevisionId: { not: null } },
    include: {
      publishedRevision: { include: { sections: { orderBy: { sortOrder: "asc" }, include: { _count: { select: { questions: true } } } } } },
      attempts: { where: { userId: session.user.id }, orderBy: { createdAt: "desc" }, take: 5 },
    },
  });
  if (!exam || !exam.publishedRevision) return NextResponse.json({ error: `Bạn chỉ có thể mở đề ${eligibleLevel}` }, { status: 403 });
  return NextResponse.json({
    exam: {
      id: exam.id, name: exam.name, level: exam.hskLevel,
      sections: exam.publishedRevision.sections.map((section) => ({ id: section.id, type: section.type, title: section.title, questionCount: section._count.questions })),
      questionCount: exam.publishedRevision.sections.reduce((total, section) => total + section._count.questions, 0),
    },
    attempts: exam.attempts,
  });
}
