import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { enqueueExamJob } from "@/lib/exam/job-service";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ examId: string; cueId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId, cueId } = await params;
  const cue = await prisma.examAudioCue.findFirst({ where: { id: cueId, revision: { examId }, reviewStatus: "VERIFIED" } });
  if (!cue) return NextResponse.json({ error: "Audio cue chưa được verify" }, { status: 404 });
  const type = cue.groupId ? "REGENERATE_GROUP_AUDIO" : cue.partId ? "REGENERATE_PART_AUDIO" : "REGENERATE_QUESTION_AUDIO";
  const job = await enqueueExamJob({
    revisionId: cue.revisionId,
    type,
    dedupeKey: `${type}:${cue.id}:${cue.boundaryRevision}`,
    payload: { cueId: cue.id },
  });
  return NextResponse.json({ jobId: job.id, status: job.status }, { status: 202 });
}

