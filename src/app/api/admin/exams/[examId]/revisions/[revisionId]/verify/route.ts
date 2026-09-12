import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { enqueueExamJob } from "@/lib/exam/job-service";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ examId: string; revisionId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId, revisionId } = await params;
  const revision = await prisma.examRevision.findFirst({
    where: { id: revisionId, examId, status: "READY_FOR_REVIEW" },
    include: { questions: true, audioCues: true },
  });
  if (!revision) return NextResponse.json({ error: "Revision chưa sẵn sàng để verify" }, { status: 409 });
  if (revision.questions.length === 0) return NextResponse.json({ error: "Đề chưa có câu hỏi" }, { status: 400 });
  const unverifiedQuestions = revision.questions.filter((question) => question.reviewStatus !== "VERIFIED");
  const unverifiedCues = revision.audioCues.filter((cue) => cue.reviewStatus !== "VERIFIED" || cue.verifiedStartMs == null || cue.verifiedEndMs == null);
  if (unverifiedQuestions.length > 0 || unverifiedCues.length > 0) {
    return NextResponse.json({ error: `Còn ${unverifiedQuestions.length} câu hỏi và ${unverifiedCues.length} audio boundary chưa verify` }, { status: 400 });
  }
  const nextVerificationRevision = revision.verificationRevision + 1;
  const job = await prisma.$transaction(async (tx) => {
    await tx.examRevision.update({
      where: { id: revision.id },
      data: { status: "VERIFIED", verificationRevision: nextVerificationRevision },
    });
    return enqueueExamJob({
      revisionId: revision.id,
      type: "GENERATE_EXAM_AUDIO",
      dedupeKey: `GENERATE_EXAM_AUDIO:${revision.id}:${nextVerificationRevision}`,
      maxAttempts: 3,
      tx,
    });
  });
  return NextResponse.json({ jobId: job.id, status: job.status }, { status: 202 });
}

