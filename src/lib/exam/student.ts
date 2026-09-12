import type { ExamAttempt, Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { s3Service } from "../s3-service";
import { publicAnswerSpec } from "./answer";

export async function getAttemptForUser(attemptId: string, userId: string) {
  return prisma.examAttempt.findFirst({
    where: { id: attemptId, userId },
    include: {
      exam: true,
      answers: true,
      revision: {
        include: {
          assets: { where: { kind: "EXTRACTED_IMAGE", status: "READY" } },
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
                      options: { orderBy: { sortOrder: "asc" }, include: { imageAsset: true } },
                      audioCue: { include: { generatedAudio: true } },
                      group: { include: { audioCue: { include: { generatedAudio: true } } } },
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
}

function activeGeneratedAudio(question: {
  audioCue: { boundaryRevision: number; generatedAudio: Array<{ boundaryRevision: number; status: string; objectKey: string }> } | null;
  group: { audioCue: { boundaryRevision: number; generatedAudio: Array<{ boundaryRevision: number; status: string; objectKey: string }> } | null } | null;
}) {
  const cue = question.audioCue ?? question.group?.audioCue ?? null;
  return cue?.generatedAudio.find((audio) => audio.boundaryRevision === cue.boundaryRevision && audio.status === "READY") ?? null;
}

export async function publicAttemptPayload(attempt: NonNullable<Awaited<ReturnType<typeof getAttemptForUser>>>, revealAll = false) {
  const answerByQuestion = new Map(attempt.answers.map((answer) => [answer.questionId, answer]));
  const allowedIds = Array.isArray(attempt.questionFilter)
    ? new Set((attempt.questionFilter as unknown[]).filter((id): id is string => typeof id === "string"))
    : null;
  const audioUrlByKey = new Map<string, Promise<string>>();
  const imageAssetById = new Map(attempt.revision.assets.map((asset) => [asset.id, asset]));
  const imageUrlByKey = new Map<string, Promise<string>>();
  const imageUrl = (objectKey: string) => {
    let pending = imageUrlByKey.get(objectKey);
    if (!pending) {
      pending = s3Service.getPresignedUrl(objectKey);
      imageUrlByKey.set(objectKey, pending);
    }
    return pending;
  };
  const sections = await Promise.all(attempt.revision.sections.map(async (section) => ({
    id: section.id,
    type: section.type,
    title: section.title,
    instructions: section.instructions,
    parts: await Promise.all(section.parts.map(async (part) => ({
      id: part.id,
      title: part.title,
      instructions: part.instructions,
      groups: part.groups.map((group) => ({ id: group.id, title: group.title, passage: group.passage })),
      questions: await Promise.all(part.questions.filter((question) => !allowedIds || allowedIds.has(question.id)).map(async (question) => {
        const storedAnswer = answerByQuestion.get(question.id);
        const reveal = revealAll || (attempt.mode === "LEARNING" && Boolean(storedAnswer?.checkedAt));
        const audio = activeGeneratedAudio(question);
        let audioUrl: string | null = null;
        if (audio) {
          let pending = audioUrlByKey.get(audio.objectKey);
          if (!pending) {
            pending = s3Service.getPresignedUrl(audio.objectKey);
            audioUrlByKey.set(audio.objectKey, pending);
          }
          audioUrl = await pending;
        }
        const sourceRefs = question.sourceRefs && typeof question.sourceRefs === "object" && !Array.isArray(question.sourceRefs)
          ? question.sourceRefs as Record<string, unknown>
          : {};
        const questionImageAssetIds = Array.isArray(sourceRefs.imageAssetIds)
          ? sourceRefs.imageAssetIds.filter((id): id is string => typeof id === "string")
          : [];
        return {
          id: question.id,
          number: question.number,
          questionType: question.questionType,
          questionText: question.questionText,
          transcript: reveal ? question.transcript : null,
          explanation: reveal ? question.explanation : null,
          correctAnswer: reveal ? publicAnswerSpec(question.answerSpec) : null,
          imageUrls: await Promise.all(questionImageAssetIds.flatMap((assetId) => {
            const asset = imageAssetById.get(assetId);
            return asset ? [imageUrl(asset.objectKey)] : [];
          })),
          options: await Promise.all(question.options.map(async (option) => ({
            id: option.id,
            key: option.key,
            text: option.text,
            imageUrl: option.imageAsset ? await imageUrl(option.imageAsset.objectKey) : null,
          }))),
          groupId: question.groupId,
          audioUrl,
          answer: storedAnswer?.answer ?? null,
          checked: Boolean(storedAnswer?.checkedAt),
          isCorrect: reveal ? storedAnswer?.isCorrect ?? null : null,
        };
      })),
    }))),
  })));
  return {
    attempt: {
      id: attempt.id,
      examId: attempt.examId,
      examName: attempt.exam.name,
      level: attempt.exam.hskLevel,
      mode: attempt.mode,
      status: attempt.status,
      currentSectionId: attempt.currentSectionId,
      currentQuestionId: attempt.currentQuestionId,
      version: attempt.version,
      score: revealAll ? attempt.score : null,
      correctCount: revealAll ? attempt.correctCount : null,
      totalQuestions: revealAll ? attempt.totalQuestions : null,
      sectionScores: revealAll ? attempt.sectionScores : null,
      submittedAt: attempt.submittedAt,
    },
    sections,
  };
}

export function answerPayload(value: unknown): Prisma.InputJsonValue | null {
  if (value === null || value === undefined) return null;
  const serialized = JSON.stringify(value);
  if (!serialized || serialized.length > 20_000) return null;
  return JSON.parse(serialized) as Prisma.InputJsonValue;
}

export function attemptQuestionIds(attempt: ExamAttempt, allQuestionIds: string[]): string[] {
  if (!Array.isArray(attempt.questionFilter)) return allQuestionIds;
  const allowed = new Set((attempt.questionFilter as unknown[]).filter((id): id is string => typeof id === "string"));
  return allQuestionIds.filter((id) => allowed.has(id));
}
