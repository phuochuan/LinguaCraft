import { createHash } from "node:crypto";
import type { ExamAssetKind, Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { s3Service } from "../s3-service";
import type { ExtractedExamPdfImage } from "./pdf-parser";

type ProcessingArtifactKind = Extract<ExamAssetKind, "PDF_STRUCTURE" | "STT_NORMALIZED" | "AI_MAPPING">;

export async function persistExamProcessingArtifact(input: {
  jobId: string;
  examId: string;
  revisionId: string;
  revisionVersion: number;
  kind: ProcessingArtifactKind;
  filename: string;
  payload: unknown;
  metadata?: Prisma.InputJsonObject;
}) {
  const body = Buffer.from(JSON.stringify(input.payload), "utf8");
  const checksum = createHash("sha256").update(body).digest("hex");
  const objectKey = `exams/${input.examId}/revisions/${input.revisionVersion}/processing/${input.jobId}/${input.filename}`;
  await s3Service.upload({
    key: objectKey,
    body,
    contentType: "application/json",
    cacheControl: "private, no-store",
  });
  return prisma.examAsset.upsert({
    where: { objectKey },
    create: {
      examId: input.examId,
      revisionId: input.revisionId,
      kind: input.kind,
      status: "READY",
      objectKey,
      mimeType: "application/json",
      sizeBytes: BigInt(body.length),
      checksum,
      metadata: {
        schemaVersion: 1,
        jobId: input.jobId,
        ...(input.metadata ?? {}),
      },
    },
    update: {
      status: "READY",
      sizeBytes: BigInt(body.length),
      checksum,
      metadata: {
        schemaVersion: 1,
        jobId: input.jobId,
        ...(input.metadata ?? {}),
      },
    },
  });
}

export async function findReusableExamArtifact(revisionId: string, kind: ProcessingArtifactKind) {
  return prisma.examAsset.findFirst({
    where: { revisionId, kind, status: "READY" },
    orderBy: { createdAt: "desc" },
  });
}

export async function persistExtractedExamImages(input: {
  examId: string;
  revisionId: string;
  revisionVersion: number;
  images: ExtractedExamPdfImage[];
}) {
  const assets = [];
  for (const image of input.images) {
    const objectKey = `exams/${input.examId}/revisions/${input.revisionVersion}/images/${image.id}.png`;
    await s3Service.upload({
      key: objectKey,
      body: image.data,
      contentType: "image/png",
      cacheControl: "private, max-age=31536000, immutable",
    });
    assets.push(await prisma.examAsset.upsert({
      where: { objectKey },
      create: {
        examId: input.examId,
        revisionId: input.revisionId,
        kind: "EXTRACTED_IMAGE",
        status: "READY",
        objectKey,
        originalFilename: `${image.id}.png`,
        mimeType: "image/png",
        sizeBytes: BigInt(image.data.length),
        checksum: image.checksum,
        metadata: {
          sourceId: image.id,
          page: image.page,
          order: image.order,
          width: image.width,
          height: image.height,
        },
      },
      update: {
        status: "READY",
        sizeBytes: BigInt(image.data.length),
        checksum: image.checksum,
        metadata: {
          sourceId: image.id,
          page: image.page,
          order: image.order,
          width: image.width,
          height: image.height,
        },
      },
    }));
  }
  return assets;
}
