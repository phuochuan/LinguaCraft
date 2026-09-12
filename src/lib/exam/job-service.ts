import { hostname } from "node:os";
import type { ExamJob, ExamJobStatus, ExamJobType, Prisma } from "@prisma/client";
import { prisma } from "../prisma";

const LEASE_MS = 5 * 60 * 1000;
const DEFAULT_EXTERNAL_CALLBACK_TIMEOUT_MS = 2 * 60 * 60 * 1000;

export const EXAM_WORKER_ID = `${hostname()}:${process.pid}`;

export async function enqueueExamJob(input: {
  revisionId: string;
  type: ExamJobType;
  dedupeKey: string;
  payload?: Prisma.InputJsonValue;
  maxAttempts?: number;
  tx?: Prisma.TransactionClient;
}): Promise<ExamJob> {
  const database = input.tx ?? prisma;
  return database.examJob.upsert({
    where: { dedupeKey: input.dedupeKey },
    create: {
      revisionId: input.revisionId,
      type: input.type,
      dedupeKey: input.dedupeKey,
      input: input.payload,
      maxAttempts: input.maxAttempts ?? 3,
    },
    update: {},
  });
}

export async function recoverStaleExamJobs(): Promise<number> {
  const staleBefore = new Date(Date.now() - LEASE_MS);
  const configuredCallbackTimeout = Number(process.env.DEEPGRAM_CALLBACK_TIMEOUT_MS);
  const callbackTimeoutMs = Number.isFinite(configuredCallbackTimeout) && configuredCallbackTimeout >= 5 * 60 * 1000
    ? configuredCallbackTimeout
    : DEFAULT_EXTERNAL_CALLBACK_TIMEOUT_MS;
  const callbackStaleBefore = new Date(Date.now() - callbackTimeoutMs);
  const recovered = await prisma.$executeRaw`
    UPDATE "exam_jobs"
    SET "status" = 'QUEUED'::"ExamJobStatus", "stage" = 'recovered_after_stale_lease',
        "lockedAt" = NULL, "lockedBy" = NULL, "heartbeatAt" = NULL,
        "runAfter" = NOW(), "updatedAt" = NOW()
    WHERE "status" = 'RUNNING'::"ExamJobStatus"
      AND COALESCE("heartbeatAt", "lockedAt") < ${staleBefore}
      AND "attempt" < "maxAttempts"
  `;
  await prisma.$executeRaw`
    UPDATE "exam_jobs"
    SET "status" = 'FAILED'::"ExamJobStatus", "stage" = 'failed',
        "errorCode" = 'STALE_LEASE_EXHAUSTED',
        "errorMessage" = 'Worker stopped and the job exhausted its attempts',
        "completedAt" = NOW(), "lockedAt" = NULL, "lockedBy" = NULL,
        "heartbeatAt" = NULL, "updatedAt" = NOW()
    WHERE "status" = 'RUNNING'::"ExamJobStatus"
      AND COALESCE("heartbeatAt", "lockedAt") < ${staleBefore}
      AND "attempt" >= "maxAttempts"
  `;
  const recoveredCallbacks = await prisma.$executeRaw`
    UPDATE "exam_jobs"
    SET "status" = 'QUEUED'::"ExamJobStatus", "stage" = 'deepgram_callback_timeout_retry',
        "lockedAt" = NULL, "lockedBy" = NULL, "heartbeatAt" = NULL,
        "runAfter" = NOW(), "errorCode" = 'DEEPGRAM_CALLBACK_TIMEOUT',
        "errorMessage" = 'Deepgram callback was not received before timeout', "updatedAt" = NOW()
    WHERE "status" = 'WAITING_EXTERNAL'::"ExamJobStatus"
      AND "updatedAt" < ${callbackStaleBefore}
      AND "attempt" < "maxAttempts"
  `;
  await prisma.$executeRaw`
    UPDATE "exam_jobs"
    SET "status" = 'FAILED'::"ExamJobStatus", "stage" = 'failed',
        "errorCode" = 'DEEPGRAM_CALLBACK_TIMEOUT',
        "errorMessage" = 'Deepgram callback was not received before timeout',
        "completedAt" = NOW(), "lockedAt" = NULL, "lockedBy" = NULL,
        "heartbeatAt" = NULL, "updatedAt" = NOW()
    WHERE "status" = 'WAITING_EXTERNAL'::"ExamJobStatus"
      AND "updatedAt" < ${callbackStaleBefore}
      AND "attempt" >= "maxAttempts"
  `;
  return recovered + recoveredCallbacks;
}

export async function claimNextExamJob(workerId = EXAM_WORKER_ID): Promise<ExamJob | null> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "exam_jobs"
      WHERE "status" = 'QUEUED'::"ExamJobStatus"
        AND "runAfter" <= NOW()
        AND "attempt" < "maxAttempts"
      ORDER BY "createdAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    `;
    const id = rows[0]?.id;
    if (!id) return null;
    return tx.examJob.update({
      where: { id },
      data: {
        status: "RUNNING",
        stage: "starting",
        progress: 1,
        attempt: { increment: 1 },
        lockedAt: new Date(),
        lockedBy: workerId,
        heartbeatAt: new Date(),
        startedAt: new Date(),
        completedAt: null,
        errorCode: null,
        errorMessage: null,
      },
    });
  });
}

export async function heartbeatExamJob(id: string, workerId = EXAM_WORKER_ID): Promise<boolean> {
  const result = await prisma.examJob.updateMany({
    where: { id, status: "RUNNING", lockedBy: workerId },
    data: { heartbeatAt: new Date() },
  });
  return result.count === 1;
}

export async function updateExamJob(
  id: string,
  data: { stage?: string; progress?: number; status?: ExamJobStatus },
): Promise<ExamJob> {
  return prisma.examJob.update({
    where: { id },
    data: {
      stage: data.stage,
      progress: data.progress === undefined ? undefined : Math.max(0, Math.min(100, Math.round(data.progress))),
      status: data.status,
      heartbeatAt: new Date(),
    },
  });
}

export async function completeExamJob(id: string, status: "SUCCEEDED" | "PARTIAL_FAILURE" = "SUCCEEDED") {
  return prisma.examJob.update({
    where: { id },
    data: {
      status,
      stage: status === "SUCCEEDED" ? "completed" : "partial_failure",
      progress: 100,
      completedAt: new Date(),
      heartbeatAt: new Date(),
      lockedAt: null,
      lockedBy: null,
      errorCode: null,
      errorMessage: null,
    },
  });
}

export function examError(error: unknown): { code: string; message: string; retryable: boolean } {
  const message = error instanceof Error ? error.message : String(error);
  if (/PDF_OCR_REQUIRED|INVALID_|UNSUPPORTED_|MISSING_SOURCE|AI_MAPPING_INVALID/iu.test(message)) {
    return { code: message.split(":", 1)[0].slice(0, 80), message, retryable: false };
  }
  if (/ENOSPC|out of memory|oom/iu.test(message)) {
    return { code: "WORKER_RESOURCE_EXHAUSTED", message, retryable: true };
  }
  return { code: "EXAM_PROCESSING_FAILED", message, retryable: true };
}

export async function failExamJob(job: ExamJob, error: unknown): Promise<ExamJob> {
  const normalized = examError(error);
  const retry = normalized.retryable && job.attempt < job.maxAttempts;
  const delayMs = Math.min(15 * 60 * 1000, 30_000 * 2 ** Math.max(0, job.attempt - 1));
  return prisma.examJob.update({
    where: { id: job.id },
    data: {
      status: retry ? "QUEUED" : "FAILED",
      stage: retry ? "retry_scheduled" : "failed",
      runAfter: retry ? new Date(Date.now() + delayMs) : job.runAfter,
      completedAt: retry ? null : new Date(),
      lockedAt: null,
      lockedBy: null,
      heartbeatAt: null,
      errorCode: normalized.code,
      errorMessage: normalized.message.slice(0, 2000),
    },
  });
}

export function publicExamJob(job: ExamJob) {
  return {
    id: job.id,
    revisionId: job.revisionId,
    type: job.type,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    attempt: job.attempt,
    maxAttempts: job.maxAttempts,
    errorCode: job.errorCode,
    error: job.errorMessage,
    updatedAt: job.updatedAt.toISOString(),
  };
}
