import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { prisma } from "../prisma";
import { VOCABULARY_IMPORT_JOB_TTL_MS, type VocabularyImportJobEvent, type VocabularyImportJobResult } from "./job-types";

const JOB_DIRECTORY = resolve(process.cwd(), "data", "vocabulary-import-jobs");

export type VocabularyImportJobStatus = "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";

export interface VocabularyImportJobRecord {
  id: string;
  lessonId: string;
  teacherId: string;
  originalFilename: string;
  filePath: string;
  resultPath: string | null;
  status: VocabularyImportJobStatus;
  stage: string;
  progress: number;
  error: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

function assertJobPath(path: string): string {
  const resolved = resolve(path);
  if (!resolved.startsWith(`${JOB_DIRECTORY}${sep}`)) {
    throw new Error("Vocabulary import job path is outside the private job directory");
  }
  return resolved;
}

export async function createVocabularyImportJob(input: {
  lessonId: string;
  teacherId: string;
  originalFilename: string;
  pdf: Buffer;
}): Promise<VocabularyImportJobRecord> {
  await mkdir(JOB_DIRECTORY, { recursive: true });
  const id = randomUUID();
  const filePath = join(JOB_DIRECTORY, `${id}.pdf`);
  await writeFile(filePath, input.pdf, { flag: "wx" });

  try {
    const rows = await prisma.$queryRaw<VocabularyImportJobRecord[]>`
      INSERT INTO "vocabulary_import_jobs" (
        "id", "lessonId", "teacherId", "originalFilename", "filePath", "expiresAt", "updatedAt"
      ) VALUES (
        ${id}, ${input.lessonId}, ${input.teacherId}, ${input.originalFilename.slice(0, 255)},
        ${filePath}, ${new Date(Date.now() + VOCABULARY_IMPORT_JOB_TTL_MS)}, NOW()
      )
      RETURNING *
    `;
    return rows[0];
  } catch (error) {
    await rm(filePath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function getVocabularyImportJobForTeacher(id: string, teacherId: string) {
  const rows = await prisma.$queryRaw<VocabularyImportJobRecord[]>`
    SELECT * FROM "vocabulary_import_jobs" WHERE "id" = ${id} AND "teacherId" = ${teacherId} LIMIT 1
  `;
  return rows[0] ?? null;
}

export function toVocabularyImportJobEvent(job: VocabularyImportJobRecord): VocabularyImportJobEvent {
  return {
    id: job.id,
    status: job.status,
    stage: job.stage as VocabularyImportJobEvent["stage"],
    progress: job.progress,
    error: job.error,
    updatedAt: job.updatedAt.toISOString(),
  };
}

export async function claimNextVocabularyImportJob(): Promise<VocabularyImportJobRecord | null> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "vocabulary_import_jobs"
      WHERE "status" = 'QUEUED'::"VocabularyImportJobStatus"
        AND "expiresAt" > NOW()
      ORDER BY "createdAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    `;
    const id = rows[0]?.id;
    if (!id) return null;
    const claimed = await tx.$queryRaw<VocabularyImportJobRecord[]>`
      UPDATE "vocabulary_import_jobs"
      SET "status" = 'PROCESSING'::"VocabularyImportJobStatus",
          "stage" = 'parsing_pdf', "progress" = 5, "startedAt" = NOW(),
          "error" = NULL, "updatedAt" = NOW()
      WHERE "id" = ${id}
      RETURNING *
    `;
    return claimed[0] ?? null;
  });
}

export async function updateVocabularyImportJob(
  id: string,
  data: { status?: VocabularyImportJobStatus; stage?: string; progress?: number; error?: string | null },
) {
  const hasError = Object.prototype.hasOwnProperty.call(data, "error");
  const rows = await prisma.$queryRaw<VocabularyImportJobRecord[]>`
    UPDATE "vocabulary_import_jobs"
    SET "status" = COALESCE(CAST(${data.status ?? null} AS "VocabularyImportJobStatus"), "status"),
        "stage" = COALESCE(${data.stage ?? null}, "stage"),
        "progress" = COALESCE(${data.progress ?? null}, "progress"),
        "error" = CASE WHEN ${hasError} THEN ${data.error ?? null} ELSE "error" END,
        "updatedAt" = NOW()
    WHERE "id" = ${id}
    RETURNING *
  `;
  return rows[0];
}

export async function completeVocabularyImportJob(id: string, result: VocabularyImportJobResult) {
  await mkdir(JOB_DIRECTORY, { recursive: true });
  const resultPath = join(JOB_DIRECTORY, `${id}.result.json`);
  const temporaryPath = join(JOB_DIRECTORY, `${id}.result.tmp`);
  await writeFile(temporaryPath, JSON.stringify(result), { flag: "w" });
  await rename(temporaryPath, resultPath);
  const rows = await prisma.$queryRaw<VocabularyImportJobRecord[]>`
    UPDATE "vocabulary_import_jobs"
    SET "status" = 'COMPLETED'::"VocabularyImportJobStatus", "stage" = 'completed',
        "progress" = 100, "resultPath" = ${resultPath}, "completedAt" = NOW(),
        "error" = NULL, "updatedAt" = NOW()
    WHERE "id" = ${id}
    RETURNING *
  `;
  return rows[0];
}

export async function failVocabularyImportJob(id: string, error: unknown) {
  const message = error instanceof Error ? error.message : "Không thể xử lý vocabulary import";
  const rows = await prisma.$queryRaw<VocabularyImportJobRecord[]>`
    UPDATE "vocabulary_import_jobs"
    SET "status" = 'FAILED'::"VocabularyImportJobStatus", "stage" = 'failed',
        "error" = ${message.slice(0, 1000)}, "completedAt" = NOW(), "updatedAt" = NOW()
    WHERE "id" = ${id}
    RETURNING *
  `;
  return rows[0];
}

export async function readVocabularyImportJobPdf(job: VocabularyImportJobRecord): Promise<Buffer> {
  return readFile(assertJobPath(job.filePath));
}

export async function readVocabularyImportJobResult(job: VocabularyImportJobRecord): Promise<VocabularyImportJobResult> {
  if (!job.resultPath) throw new Error("Job chưa có kết quả preview");
  const value = await readFile(assertJobPath(job.resultPath), "utf8");
  return JSON.parse(value) as VocabularyImportJobResult;
}

export async function cleanupExpiredVocabularyImportJobs(): Promise<number> {
  const expired = await prisma.$queryRaw<Array<{ id: string; filePath: string; resultPath: string | null }>>`
    SELECT "id", "filePath", "resultPath"
    FROM "vocabulary_import_jobs"
    WHERE "expiresAt" <= NOW()
    ORDER BY "expiresAt" ASC
    LIMIT 100
  `;
  for (const job of expired) {
    for (const path of [
      job.filePath,
      job.resultPath,
      join(JOB_DIRECTORY, `${job.id}.result.json`),
      join(JOB_DIRECTORY, `${job.id}.result.tmp`),
    ]) {
      if (!path) continue;
      await rm(assertJobPath(path), { force: true }).catch(() => undefined);
    }
  }
  if (expired.length > 0) {
    for (const job of expired) {
      await prisma.$executeRaw`DELETE FROM "vocabulary_import_jobs" WHERE "id" = ${job.id}`;
    }
  }
  return expired.length;
}
