import type { ExamQuestionType } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireTeacher } from "@/lib/admin-auth";
import { asJson } from "@/lib/exam/util";
import { prisma } from "@/lib/prisma";

const updateSchema = z.object({
  number: z.number().int().positive().max(500).optional(),
  questionText: z.string().trim().max(10_000).nullable().optional(),
  transcript: z.string().trim().max(30_000).nullable().optional(),
  explanation: z.string().trim().max(20_000).nullable().optional(),
  questionType: z.enum(["SINGLE_CHOICE", "TRUE_FALSE", "IMAGE_CHOICE", "FILL_BLANK_CHOICE", "FILL_BLANK_TEXT", "MATCHING", "SENTENCE_ORDERING"]).optional(),
  correctAnswer: z.unknown().optional(),
  options: z.array(z.object({
    key: z.string().trim().min(1).max(8),
    text: z.string().trim().max(5000).nullable(),
    imageAssetId: z.string().min(1).nullable().optional(),
  })).max(20).superRefine((options, context) => {
    const keys = options.map((option) => option.key);
    if (new Set(keys).size !== keys.length) {
      context.addIssue({ code: "custom", message: "Mã đáp án không được trùng nhau" });
    }
  }).optional(),
  questionImageAssetIds: z.array(z.string().min(1)).max(24).optional(),
  audioStartMs: z.number().int().nonnegative().nullable().optional(),
  audioEndMs: z.number().int().positive().nullable().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ examId: string; questionId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId, questionId } = await params;
  let input: z.infer<typeof updateSchema>;
  try {
    input = updateSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Dữ liệu câu hỏi không hợp lệ" }, { status: 400 });
  }

  const question = await prisma.examQuestion.findFirst({
    where: { id: questionId, revision: { examId, status: { notIn: ["PUBLISHED", "SUPERSEDED"] } } },
    include: {
      section: { select: { type: true } },
      revision: { include: { assets: { where: { kind: "SOURCE_AUDIO", status: "READY" }, take: 1 } } },
      audioCue: true,
      group: { include: { audioCue: true } },
    },
  });
  if (!question) return NextResponse.json({ error: "Câu hỏi không tồn tại hoặc revision đã publish" }, { status: 404 });
  const requestedImageAssetIds = [...new Set([
    ...(input.questionImageAssetIds ?? []),
    ...(input.options ?? []).flatMap((option) => option.imageAssetId ? [option.imageAssetId] : []),
  ])];
  if (requestedImageAssetIds.length > 0) {
    const validImageCount = await prisma.examAsset.count({
      where: {
        id: { in: requestedImageAssetIds },
        revisionId: question.revisionId,
        kind: "EXTRACTED_IMAGE",
        status: "READY",
      },
    });
    if (validImageCount !== requestedImageAssetIds.length) {
      return NextResponse.json({ error: "Ảnh PDF không hợp lệ hoặc không thuộc revision này" }, { status: 400 });
    }
  }
  const cue = question.audioCue ?? question.group?.audioCue ?? null;
  const hasStart = Object.prototype.hasOwnProperty.call(input, "audioStartMs");
  const hasEnd = Object.prototype.hasOwnProperty.call(input, "audioEndMs");
  const nextStart = hasStart ? input.audioStartMs : cue?.verifiedStartMs ?? cue?.suggestedStartMs;
  const nextEnd = hasEnd ? input.audioEndMs : cue?.verifiedEndMs ?? cue?.suggestedEndMs;
  if ((hasStart || hasEnd) && (nextStart == null || nextEnd == null || nextEnd <= nextStart)) {
    return NextResponse.json({ error: "Audio start/end không hợp lệ" }, { status: 400 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.examQuestion.update({
      where: { id: question.id },
      data: {
        questionText: input.questionText,
        number: input.number,
        transcript: input.transcript,
        explanation: input.explanation,
        questionType: input.questionType as ExamQuestionType | undefined,
        answerSpec: Object.prototype.hasOwnProperty.call(input, "correctAnswer")
          ? asJson({ value: input.correctAnswer ?? null })
          : undefined,
        reviewStatus: "NEEDS_REVIEW",
        verifiedAt: null,
        verifiedById: null,
        contentVersion: { increment: 1 },
        sourceRefs: input.questionImageAssetIds
          ? asJson({
            ...(question.sourceRefs && typeof question.sourceRefs === "object" && !Array.isArray(question.sourceRefs)
              ? question.sourceRefs as Record<string, unknown>
              : {}),
            imageAssetIds: [...new Set(input.questionImageAssetIds)],
          })
          : undefined,
      },
    });
    if (input.options) {
      await tx.examQuestionOption.deleteMany({ where: { questionId: question.id } });
      if (input.options.length > 0) {
        await tx.examQuestionOption.createMany({
          data: input.options.map((option, index) => ({
            questionId: question.id,
            key: option.key,
            text: option.text,
            imageAssetId: option.imageAssetId ?? null,
            sortOrder: index,
          })),
        });
      }
    }
    if (cue && (hasStart || hasEnd)) {
      const boundaryChanged = nextStart !== cue.verifiedStartMs || nextEnd !== cue.verifiedEndMs;
      await tx.examAudioCue.update({
        where: { id: cue.id },
        data: {
          verifiedStartMs: nextStart,
          verifiedEndMs: nextEnd,
          reviewStatus: "NEEDS_REVIEW",
          verifiedAt: null,
          verifiedById: null,
          boundaryRevision: boundaryChanged ? { increment: 1 } : undefined,
          generatedAudio: { updateMany: { where: { status: "READY" }, data: { status: "STALE" } } },
        },
      });
    } else if (!cue && question.section.type === "LISTENING" && hasStart && hasEnd) {
      const sourceAudio = question.revision.assets[0];
      if (!sourceAudio) throw new Error("Source audio không tồn tại");
      await tx.examAudioCue.create({
        data: {
          revisionId: question.revisionId,
          sourceAudioAssetId: sourceAudio.id,
          questionId: question.groupId ? undefined : question.id,
          groupId: question.groupId ?? undefined,
          verifiedStartMs: nextStart,
          verifiedEndMs: nextEnd,
          boundaryRevision: 1,
          reviewStatus: "NEEDS_REVIEW",
        },
      });
    }
    await tx.examRevision.update({ where: { id: question.revisionId }, data: { status: "READY_FOR_REVIEW" } });
  });
  return NextResponse.json({ ok: true });
}
