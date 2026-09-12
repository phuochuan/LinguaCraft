import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { getStudentHighestActiveHskLevel } from "@/lib/exam/access";
import { prisma } from "@/lib/prisma";

const inputSchema = z.object({ mode: z.enum(["LEARNING", "EXAM"]) });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ examId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId } = await params;
  let input: z.infer<typeof inputSchema>;
  try { input = inputSchema.parse(await request.json()); }
  catch { return NextResponse.json({ error: "Chế độ luyện đề không hợp lệ" }, { status: 400 }); }

  const eligibleLevel = await getStudentHighestActiveHskLevel(session.user.id);
  if (!eligibleLevel) return NextResponse.json({ error: "Bạn chưa tham gia lớp HSK đang hoạt động" }, { status: 403 });
  const exam = await prisma.exam.findFirst({ where: { id: examId, hskLevel: eligibleLevel, publishedRevisionId: { not: null } } });
  if (!exam?.publishedRevisionId) return NextResponse.json({ error: `Bạn chỉ có thể làm đề ${eligibleLevel}` }, { status: 403 });
  const existing = await prisma.examAttempt.findFirst({
    where: { examId, revisionId: exam.publishedRevisionId, userId: session.user.id, mode: input.mode, status: "IN_PROGRESS", retryOfAttemptId: null },
    orderBy: { updatedAt: "desc" },
  });
  if (existing) return NextResponse.json({ attemptId: existing.id, resumed: true });
  const attempt = await prisma.examAttempt.create({
    data: { examId, revisionId: exam.publishedRevisionId, userId: session.user.id, mode: input.mode },
  });
  return NextResponse.json({ attemptId: attempt.id, resumed: false }, { status: 201 });
}
