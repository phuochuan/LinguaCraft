import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { asJson } from "@/lib/exam/util";
import { persistExamProcessingArtifact } from "@/lib/exam/artifacts";
import {
  deepgramCallbackError,
  normalizeDeepgramCallback,
  parseCallbackBasicAuth,
  verifyDeepgramCallbackToken,
  type DeepgramPendingRequest,
} from "@/lib/exam/deepgram";
import { failExamJob } from "@/lib/exam/job-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CALLBACK_BYTES = 25 * 1024 * 1024;

function jobInput(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

async function failCallbackJob(
  job: Awaited<ReturnType<typeof prisma.examJob.findUniqueOrThrow>>,
  input: Record<string, unknown>,
  message: string,
) {
  const retryInput = { ...input };
  delete retryInput.deepgram;
  await prisma.examJob.update({ where: { id: job.id }, data: { input: asJson(retryInput) } });
  const failed = await failExamJob(job, new Error(`DEEPGRAM_TRANSCRIPTION_FAILED: ${message}`));
  if (failed.status === "FAILED") {
    await prisma.examRevision.update({
      where: { id: job.revisionId },
      data: {
        status: "FAILED",
        failureCode: "DEEPGRAM_TRANSCRIPTION_FAILED",
        failureMessage: message.slice(0, 2000),
      },
    });
  }
}

export async function POST(request: Request) {
  const credentials = parseCallbackBasicAuth(request.headers.get("authorization"));
  if (!credentials) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const configuredKeyId = process.env.DEEPGRAM_API_KEY_ID?.trim();
  if (configuredKeyId && request.headers.get("dg-token") !== configuredKeyId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_CALLBACK_BYTES) {
    return NextResponse.json({ error: "Callback payload too large" }, { status: 413 });
  }

  const job = await prisma.examJob.findUnique({
    where: { id: credentials.jobId },
    include: { revision: { include: { exam: true } } },
  });
  if (!job || job.type !== "IMPORT_EXAM") {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }
  const input = jobInput(job.input);
  const pending = input.deepgram && typeof input.deepgram === "object" && !Array.isArray(input.deepgram)
    ? input.deepgram as DeepgramPendingRequest
    : null;
  if (!pending?.callbackTokenHash || !verifyDeepgramCallbackToken(credentials.token, pending.callbackTokenHash)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const bodyText = await request.text();
  if (Buffer.byteLength(bodyText, "utf8") > MAX_CALLBACK_BYTES) {
    return NextResponse.json({ error: "Callback payload too large" }, { status: 413 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(bodyText);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const providerError = deepgramCallbackError(payload);
  if (providerError) {
    await failCallbackJob(job, input, providerError);
    console.error(JSON.stringify({ event: "exam_deepgram_callback_failed", jobId: job.id, error: providerError }));
    return NextResponse.json({ received: true });
  }

  let normalized: ReturnType<typeof normalizeDeepgramCallback>;
  try {
    normalized = normalizeDeepgramCallback(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await failCallbackJob(job, input, message);
    console.error(JSON.stringify({ event: "exam_deepgram_callback_invalid", jobId: job.id, error: message }));
    return NextResponse.json({ received: true });
  }
  if (pending.requestId && pending.requestId !== normalized.requestId) {
    return NextResponse.json({ error: "Request ID mismatch" }, { status: 409 });
  }

  await persistExamProcessingArtifact({
    jobId: job.id,
    examId: job.revision.examId,
    revisionId: job.revisionId,
    revisionVersion: job.revision.version,
    kind: "STT_NORMALIZED",
    filename: "stt-normalized.json",
    payload: normalized.transcript,
    metadata: {
      provider: "deepgram",
      requestId: normalized.requestId,
      model: pending.model,
    },
  });

  const audioAssetId = typeof input.audioAssetId === "string" ? input.audioAssetId : null;
  await prisma.$transaction(async (tx) => {
    if (audioAssetId) {
      await tx.examAsset.updateMany({
        where: { id: audioAssetId, revisionId: job.revisionId, kind: "SOURCE_AUDIO" },
        data: { durationMs: normalized.transcript.durationMs },
      });
    }
    const current = await tx.examJob.findUnique({ where: { id: job.id } });
    if (!current) return;
    const canResume = current.status === "WAITING_EXTERNAL"
      || current.status === "QUEUED"
      || current.status === "FAILED"
      || (current.status === "RUNNING" && ["transcribing_audio", "submitting_to_deepgram", "waiting_for_deepgram_callback"].includes(current.stage));
    const deepgram: DeepgramPendingRequest = {
      ...pending,
      requestId: normalized.requestId,
      submittedAt: pending.submittedAt || new Date().toISOString(),
    };
    await tx.examJob.update({
      where: { id: job.id },
      data: {
        input: asJson({ ...input, deepgram }),
        status: canResume ? "QUEUED" : undefined,
        stage: canResume ? "transcription_received" : undefined,
        progress: canResume ? 65 : undefined,
        runAfter: canResume ? new Date() : undefined,
        lockedAt: canResume ? null : undefined,
        lockedBy: canResume ? null : undefined,
        heartbeatAt: canResume ? null : undefined,
        completedAt: canResume ? null : undefined,
        errorCode: canResume ? null : undefined,
        errorMessage: canResume ? null : undefined,
      },
    });
    await tx.examRevision.update({
      where: { id: job.revisionId },
      data: { status: "PROCESSING", failureCode: null, failureMessage: null },
    });
  });

  console.info(JSON.stringify({
    event: "exam_deepgram_callback_received",
    jobId: job.id,
    requestId: normalized.requestId,
    durationMs: normalized.transcript.durationMs,
    segments: normalized.transcript.segments.length,
  }));
  return NextResponse.json({ received: true });
}
