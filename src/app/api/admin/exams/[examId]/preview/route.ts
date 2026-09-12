import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { s3Service } from "@/lib/s3-service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ examId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId } = await params;
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: {
      revisions: {
        where: { status: { in: ["READY_TO_PREVIEW", "PUBLISHED"] } },
        orderBy: { version: "desc" }, take: 1,
        include: {
          assets: { where: { kind: "EXTRACTED_IMAGE", status: "READY" } },
          sections: { orderBy: { sortOrder: "asc" }, include: { parts: { orderBy: { sortOrder: "asc" }, include: { groups: true, questions: { orderBy: { sortOrder: "asc" }, include: { options: { include: { imageAsset: true } }, audioCue: { include: { generatedAudio: true } }, group: { include: { audioCue: { include: { generatedAudio: true } } } } } } } } } },
        },
      },
    },
  });
  const revision = exam?.revisions[0];
  if (!exam || !revision) return NextResponse.json({ error: "Đề chưa sẵn sàng để preview" }, { status: 409 });
  const imageAssetById = new Map(revision.assets.map((asset) => [asset.id, asset]));
  const questions = revision.sections.flatMap((section) => section.parts.flatMap((part) => part.questions.map((question) => ({ section, part, question }))));
  const result = await Promise.all(questions.map(async ({ section, part, question }) => {
    const cue = question.audioCue ?? question.group?.audioCue ?? null;
    const generated = cue?.generatedAudio.find((audio) => audio.boundaryRevision === cue.boundaryRevision && audio.status === "READY");
    const sourceRefs = question.sourceRefs && typeof question.sourceRefs === "object" && !Array.isArray(question.sourceRefs)
      ? question.sourceRefs as Record<string, unknown>
      : {};
    const questionImageAssetIds = Array.isArray(sourceRefs.imageAssetIds)
      ? sourceRefs.imageAssetIds.filter((id): id is string => typeof id === "string")
      : [];
    return {
      id: question.id, number: question.number, section: section.type, part: part.title,
      questionType: question.questionType, questionText: question.questionText,
      passage: question.group?.passage ?? null,
      imageUrls: await Promise.all(questionImageAssetIds.flatMap((assetId) => {
        const asset = imageAssetById.get(assetId);
        return asset ? [s3Service.getPresignedUrl(asset.objectKey)] : [];
      })),
      options: await Promise.all(question.options.sort((a, b) => a.sortOrder - b.sortOrder).map(async (option) => ({
        key: option.key,
        text: option.text,
        imageUrl: option.imageAsset ? await s3Service.getPresignedUrl(option.imageAsset.objectKey) : null,
      }))),
      audioUrl: generated ? await s3Service.getPresignedUrl(generated.objectKey) : null,
    };
  }));
  return NextResponse.json({ exam: { name: exam.name, level: exam.hskLevel, revision: revision.version }, questions: result });
}
