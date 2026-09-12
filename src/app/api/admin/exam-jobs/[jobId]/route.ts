import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { publicExamJob } from "@/lib/exam/job-service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { jobId } = await params;
  const job = await prisma.examJob.findFirst({
    where: { id: jobId, revision: { exam: { createdById: teacher.id } } },
  });
  if (!job) return NextResponse.json({ error: "Job không tồn tại" }, { status: 404 });
  return NextResponse.json(publicExamJob(job));
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { jobId } = await params;
  const job = await prisma.examJob.findFirst({
    where: { id: jobId, revision: { exam: { createdById: teacher.id } } },
  });
  if (!job) return NextResponse.json({ error: "Job không tồn tại" }, { status: 404 });
  if (job.status !== "FAILED" && job.status !== "PARTIAL_FAILURE") {
    return NextResponse.json({ error: "Chỉ job lỗi mới có thể retry" }, { status: 409 });
  }
  const updated = await prisma.examJob.update({
    where: { id: job.id },
    data: {
      status: "QUEUED",
      stage: "queued_for_manual_retry",
      progress: 0,
      attempt: 0,
      runAfter: new Date(),
      completedAt: null,
      errorCode: null,
      errorMessage: null,
    },
  });
  return NextResponse.json(publicExamJob(updated));
}

