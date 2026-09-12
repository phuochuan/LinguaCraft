import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ examId: string; revisionId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId, revisionId } = await params;
  const revision = await prisma.examRevision.findFirst({
    where: { id: revisionId, examId, status: "READY_TO_PREVIEW" },
    include: { audioCues: { include: { generatedAudio: true } } },
  });
  if (!revision) return NextResponse.json({ error: "Revision chưa sẵn sàng để publish" }, { status: 409 });
  const missing = revision.audioCues.filter((cue) => !cue.generatedAudio.some((audio) => audio.boundaryRevision === cue.boundaryRevision && audio.status === "READY"));
  if (missing.length > 0) return NextResponse.json({ error: `Còn ${missing.length} audio clip chưa sẵn sàng` }, { status: 400 });

  await prisma.$transaction([
    prisma.examRevision.updateMany({ where: { examId, status: "PUBLISHED", id: { not: revision.id } }, data: { status: "SUPERSEDED" } }),
    prisma.examRevision.update({ where: { id: revision.id }, data: { status: "PUBLISHED", publishedAt: new Date() } }),
    prisma.exam.update({ where: { id: examId }, data: { publishedRevisionId: revision.id } }),
  ]);
  return NextResponse.json({ ok: true, status: "PUBLISHED" });
}

