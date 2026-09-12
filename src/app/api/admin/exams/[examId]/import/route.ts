import { NextResponse } from "next/server";
import { z } from "zod";
import { requireTeacher } from "@/lib/admin-auth";
import { enqueueExamJob } from "@/lib/exam/job-service";
import { prisma } from "@/lib/prisma";
import { s3Service } from "@/lib/s3-service";

export const runtime = "nodejs";

const importSchema = z.object({
  revisionId: z.string().min(1),
  pdfAssetId: z.string().min(1),
  audioAssetId: z.string().min(1),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ examId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId } = await params;

  let input: z.infer<typeof importSchema>;
  try {
    input = importSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Thiếu PDF hoặc audio nguồn" }, { status: 400 });
  }

  const revision = await prisma.examRevision.findFirst({
    where: { id: input.revisionId, examId, exam: { createdById: teacher.id }, status: "UPLOADING" },
  });
  if (!revision) return NextResponse.json({ error: "Draft exam không tồn tại hoặc đã được xử lý" }, { status: 409 });

  const assets = await prisma.examAsset.findMany({
    where: { id: { in: [input.pdfAssetId, input.audioAssetId] }, examId, revisionId: revision.id },
  });
  const pdf = assets.find((asset) => asset.id === input.pdfAssetId && asset.kind === "SOURCE_PDF");
  const audio = assets.find((asset) => asset.id === input.audioAssetId && asset.kind === "SOURCE_AUDIO");
  if (!pdf || !audio) return NextResponse.json({ error: "Source asset không hợp lệ" }, { status: 400 });

  const [pdfHead, audioHead] = await Promise.all([s3Service.head(pdf.objectKey), s3Service.head(audio.objectKey)]);
  if (!pdfHead || !audioHead) return NextResponse.json({ error: "PDF hoặc audio chưa upload xong" }, { status: 409 });
  if (pdfHead.contentLength !== Number(pdf.sizeBytes) || audioHead.contentLength !== Number(audio.sizeBytes)) {
    return NextResponse.json({ error: "Kích thước file trên S3 không khớp" }, { status: 400 });
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.examAsset.updateMany({
      where: { id: { in: [pdf.id, audio.id] } },
      data: { status: "READY" },
    });
    await tx.examRevision.update({
      where: { id: revision.id },
      data: { status: "QUEUED", failureCode: null, failureMessage: null },
    });
    return enqueueExamJob({
      revisionId: revision.id,
      type: "IMPORT_EXAM",
      dedupeKey: `IMPORT_EXAM:${revision.id}:${pdfHead.etag ?? pdf.id}:${audioHead.etag ?? audio.id}`,
      payload: { pdfAssetId: pdf.id, audioAssetId: audio.id },
      maxAttempts: 3,
      tx,
    });
  });

  return NextResponse.json({ examId, revisionId: revision.id, jobId: result.id, status: result.status }, { status: 202 });
}
