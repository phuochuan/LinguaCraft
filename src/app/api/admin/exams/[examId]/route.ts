import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { normalizedTranscriptSchema } from "@/lib/exam/contracts";
import { jsonForResponse } from "@/lib/exam/util";
import { prisma } from "@/lib/prisma";
import { s3Service } from "@/lib/s3-service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ examId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId } = await params;
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: {
      revisions: {
        orderBy: { version: "desc" },
        take: 1,
        include: {
          assets: true,
          jobs: { orderBy: { createdAt: "desc" } },
          sections: {
            orderBy: { sortOrder: "asc" },
            include: {
              parts: {
                orderBy: { sortOrder: "asc" },
                include: {
                  groups: { orderBy: { sortOrder: "asc" } },
                  questions: {
                    orderBy: { sortOrder: "asc" },
                    include: {
                      options: { orderBy: { sortOrder: "asc" } },
                      audioCue: { include: { generatedAudio: { orderBy: { boundaryRevision: "desc" } } } },
                      group: { include: { audioCue: { include: { generatedAudio: { orderBy: { boundaryRevision: "desc" } } } } } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!exam) return NextResponse.json({ error: "Đề thi không tồn tại" }, { status: 404 });
  const revision = exam.revisions[0];
  const includeImages = new URL(request.url).searchParams.get("includeImages") === "1";
  const sourceAudio = revision?.assets.find((asset) => asset.kind === "SOURCE_AUDIO" && asset.status === "READY");
  const sourceAudioUrl = sourceAudio ? await s3Service.getPresignedUrl(sourceAudio.objectKey) : null;
  const extractedImages = revision && includeImages
    ? await Promise.all(revision.assets
      .filter((asset) => asset.kind === "EXTRACTED_IMAGE" && asset.status === "READY")
      .map(async (asset) => {
        const metadata = asset.metadata && typeof asset.metadata === "object" && !Array.isArray(asset.metadata)
          ? asset.metadata as Record<string, unknown>
          : {};
        return {
          id: asset.id,
          sourceId: typeof metadata.sourceId === "string" ? metadata.sourceId : asset.id,
          page: typeof metadata.page === "number" ? metadata.page : null,
          order: typeof metadata.order === "number" ? metadata.order : null,
          width: typeof metadata.width === "number" ? metadata.width : null,
          height: typeof metadata.height === "number" ? metadata.height : null,
          label: asset.originalFilename,
          url: await s3Service.getPresignedUrl(asset.objectKey),
        };
      }))
    : [];
  const transcriptAsset = revision?.assets
    .filter((asset) => asset.kind === "STT_NORMALIZED" && asset.status === "READY")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  let transcriptSegments: Array<{ id: string; startMs: number; endMs: number; text: string }> = [];
  if (transcriptAsset) {
    try {
      const transcript = normalizedTranscriptSchema.parse(JSON.parse(await s3Service.downloadText(transcriptAsset.objectKey)));
      transcriptSegments = transcript.segments.map(({ id, startMs, endMs, text }) => ({ id, startMs, endMs, text }));
    } catch (error) {
      console.error(JSON.stringify({
        event: "exam_review_transcript_load_failed",
        examId,
        revisionId: revision.id,
        error: error instanceof Error ? error.message : String(error),
      }));
    }
  }
  return NextResponse.json(jsonForResponse({
    exam,
    revision,
    sourceAudioUrl,
    sourceAudioDurationMs: sourceAudio?.durationMs ?? null,
    transcriptSegments,
    extractedImages,
  }));
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ examId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId } = await params;
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: {
      id: true,
      assets: { select: { objectKey: true } },
      revisions: { select: { audioCues: { select: { generatedAudio: { select: { objectKey: true } } } } } },
    },
  });
  if (!exam) return NextResponse.json({ error: "Đề thi không tồn tại" }, { status: 404 });

  const objectKeys = [...new Set([
    ...exam.assets.map((asset) => asset.objectKey),
    ...exam.revisions.flatMap((revision) => revision.audioCues.flatMap((cue) => cue.generatedAudio.map((audio) => audio.objectKey))),
  ])];
  await prisma.$transaction(async (tx) => {
    await tx.examAttempt.deleteMany({ where: { examId: exam.id } });
    await tx.exam.delete({ where: { id: exam.id } });
  });
  const cleanup = await Promise.allSettled(objectKeys.map((objectKey) => s3Service.delete(objectKey)));
  const cleanupFailed = cleanup.filter((result) => result.status === "rejected").length;
  if (cleanupFailed > 0) console.error(JSON.stringify({ event: "exam_delete_s3_cleanup_incomplete", examId, cleanupFailed }));
  return NextResponse.json({ ok: true, cleanupFailed });
}
