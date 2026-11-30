import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ExamJob, ExamQuestionType } from "@prisma/client";
import { prisma } from "../prisma";
import { s3Service } from "../s3-service";
import { asJson } from "./util";
import { examPdfStructureSchema, examMappingSchema, normalizedTranscriptSchema, type ExamMapping, type ExamPdfStructure } from "./contracts";
import { findReusableExamArtifact, persistExamProcessingArtifact, persistExtractedExamImages } from "./artifacts";
import { createDeepgramCallbackToken, submitDeepgramUrlTranscription, type DeepgramPendingRequest } from "./deepgram";
import { parseExamPdfWithImages } from "./pdf-parser";
import { mapExamDraft, validateExamMappingSemantics } from "./mapper";
import { heartbeatExamJob, updateExamJob } from "./job-service";

const CHILD_STDERR_LIMIT = 128 * 1024;
const DEFAULT_STT_TIMEOUT_MS = 2 * 60 * 60 * 1000;
const DEFAULT_FFMPEG_TIMEOUT_MS = 10 * 60 * 1000;

type ImportInput = {
  pdfAssetId: string;
  audioAssetId: string;
  deepgram?: DeepgramPendingRequest;
};
type RegenerateInput = { cueId?: string };

function parseJobInput<T>(job: ExamJob): T {
  if (!job.input || typeof job.input !== "object" || Array.isArray(job.input)) {
    throw new Error("INVALID_JOB_INPUT: Job input bị thiếu");
  }
  return job.input as unknown as T;
}

async function runProcess(command: string, args: string[], timeoutMs: number, jobId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: process.cwd(),
      env: process.env,
      shell: false,
      stdio: ["ignore", "ignore", "pipe"],
      detached: process.platform !== "win32",
    });
    const stderr: Buffer[] = [];
    let stderrSize = 0;
    let terminationError: Error | null = null;
    let settled = false;
    const heartbeat = setInterval(() => void heartbeatExamJob(jobId), 30_000);
    const timeout = setTimeout(() => {
      terminationError = new Error(`${path.basename(command)} timed out`);
      if (process.platform !== "win32" && child.pid) {
        try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); }
      } else child.kill("SIGKILL");
    }, timeoutMs);

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      clearInterval(heartbeat);
      callback();
    };
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderrSize >= CHILD_STDERR_LIMIT) return;
      stderr.push(chunk);
      stderrSize += chunk.length;
    });
    child.on("error", (error) => finish(() => reject(error)));
    child.on("close", (code) => finish(() => {
      const detail = Buffer.concat(stderr).toString("utf8").trim();
      if (terminationError) reject(terminationError);
      else if (code !== 0) reject(new Error(detail || `${path.basename(command)} exited with code ${code}`));
      else resolve(detail);
    }));
  });
}

async function hashFile(filePath: string): Promise<string> {
  return createHash("sha256").update(await readFile(filePath)).digest("hex");
}

async function loadCheckpoint<T>(input: {
  revisionId: string;
  kind: "PDF_STRUCTURE" | "STT_NORMALIZED" | "AI_MAPPING";
  destination: string;
  parse: (value: unknown) => T;
}): Promise<T | null> {
  const artifact = await findReusableExamArtifact(input.revisionId, input.kind);
  if (!artifact) return null;
  try {
    await s3Service.downloadToFile(artifact.objectKey, input.destination);
  } catch (error) {
    throw new Error(`CHECKPOINT_LOAD_FAILED: Không đọc được ${input.kind}: ${error instanceof Error ? error.message : String(error)}`);
  }
  try {
    const value = JSON.parse(await readFile(input.destination, "utf8"));
    return input.parse(value);
  } catch (error) {
    await prisma.examAsset.update({ where: { id: artifact.id }, data: { status: "FAILED" } });
    console.error(JSON.stringify({
      event: "exam_checkpoint_invalid",
      revisionId: input.revisionId,
      kind: input.kind,
      error: error instanceof Error ? error.message : String(error),
    }));
    return null;
  }
}

function reviewStatus(question: ExamMapping["questions"][number]): "UNREVIEWED" | "NEEDS_REVIEW" {
  return question.confidence < 0.85 || question.warnings.length > 0 || question.correctAnswer == null
    ? "NEEDS_REVIEW"
    : "UNREVIEWED";
}

async function replaceDraft(
  revisionId: string,
  sourceAudioAssetId: string,
  mapping: ExamMapping,
  pdf: ExamPdfStructure,
) {
  const numbers = mapping.questions.map((question) => question.questionNumber);
  if (new Set(numbers).size !== numbers.length) throw new Error("AI_MAPPING_INVALID: Trùng question number");
  const imageAssetIdBySourceId = new Map(
    pdf.pages.flatMap((page) => page.images.flatMap((image) => image.assetId ? [[image.id, image.assetId] as const] : [])),
  );

  await prisma.$transaction(async (tx) => {
    const revision = await tx.examRevision.findUnique({ where: { id: revisionId } });
    if (!revision || !["PROCESSING", "FAILED", "READY_FOR_REVIEW"].includes(revision.status)) {
      throw new Error("INVALID_REVISION_STATE: Revision không cho phép tạo lại draft");
    }
    await tx.examSection.deleteMany({ where: { revisionId } });

    const sectionOrder = ["LISTENING", "READING", "WRITING"] as const;
    const sectionIds = new Map<string, string>();
    for (const sectionType of sectionOrder) {
      if (!mapping.questions.some((question) => question.section === sectionType)) continue;
      const section = await tx.examSection.create({
        data: { revisionId, type: sectionType, title: sectionType, sortOrder: sectionOrder.indexOf(sectionType) },
      });
      sectionIds.set(sectionType, section.id);
    }

    const partIds = new Map<string, string>();
    for (const question of mapping.questions) {
      const partCompositeKey = `${question.section}:${question.partKey}`;
      if (partIds.has(partCompositeKey)) continue;
      const sameSectionPartCount = [...partIds.keys()].filter((key) => key.startsWith(`${question.section}:`)).length;
      const part = await tx.examPart.create({
        data: {
          revisionId,
          sectionId: sectionIds.get(question.section)!,
          title: question.partTitle,
          sortOrder: sameSectionPartCount,
        },
      });
      partIds.set(partCompositeKey, part.id);
    }

    const groupIds = new Map<string, string>();
    const groupAudio = new Map<string, ExamMapping["questions"][number]["audio"]>();
    for (const question of mapping.questions) {
      if (!question.groupKey) continue;
      const groupCompositeKey = `${question.section}:${question.partKey}:${question.groupKey}`;
      if (!groupIds.has(groupCompositeKey)) {
        const partId = partIds.get(`${question.section}:${question.partKey}`)!;
        const groupCount = [...groupIds.keys()].filter((key) => key.startsWith(`${question.section}:${question.partKey}:`)).length;
        const group = await tx.examQuestionGroup.create({
          data: {
            revisionId,
            partId,
            title: question.groupTitle,
            passage: question.passage,
            transcript: question.transcript,
            sortOrder: groupCount,
            confidence: question.confidence,
            reviewStatus: reviewStatus(question),
            sourceRefs: asJson({ sourceIds: question.sourceIds }),
          },
        });
        groupIds.set(groupCompositeKey, group.id);
        groupAudio.set(groupCompositeKey, question.audio);
      }
    }

    for (const [index, question] of [...mapping.questions].sort((a, b) => a.questionNumber - b.questionNumber).entries()) {
      const partId = partIds.get(`${question.section}:${question.partKey}`)!;
      const groupCompositeKey = question.groupKey ? `${question.section}:${question.partKey}:${question.groupKey}` : null;
      const questionImageAssetIds = question.imageSourceIds
        .map((sourceId) => imageAssetIdBySourceId.get(sourceId))
        .filter((assetId): assetId is string => Boolean(assetId));
      const created = await tx.examQuestion.create({
        data: {
          revisionId,
          sectionId: sectionIds.get(question.section)!,
          partId,
          groupId: groupCompositeKey ? groupIds.get(groupCompositeKey) : null,
          number: question.questionNumber,
          sortOrder: index,
          questionType: question.questionType as ExamQuestionType,
          questionText: question.questionText,
          transcript: question.transcript,
          answerSpec: question.correctAnswer == null ? undefined : asJson({ value: question.correctAnswer }),
          explanation: question.explanation,
          confidence: question.confidence,
          reviewStatus: reviewStatus(question),
          sourceRefs: asJson({
            sourceIds: question.sourceIds,
            warnings: question.warnings,
            imageAssetIds: questionImageAssetIds,
          }),
          options: {
            create: question.options.map((option, optionIndex) => ({
              key: option.key,
              text: option.text,
              imageAssetId: option.imageSourceId
                ? imageAssetIdBySourceId.get(option.imageSourceId) ?? null
                : null,
              sortOrder: optionIndex,
            })),
          },
        },
      });
      if (!groupCompositeKey && question.audio) {
        await tx.examAudioCue.create({
          data: {
            revisionId,
            sourceAudioAssetId,
            questionId: created.id,
            suggestedStartMs: question.audio.suggestedStartMs,
            suggestedEndMs: question.audio.suggestedEndMs,
            confidence: question.confidence,
            reviewStatus: reviewStatus(question),
          },
        });
      }
    }

    for (const [groupKey, groupId] of groupIds) {
      const audio = groupAudio.get(groupKey);
      if (!audio) continue;
      await tx.examAudioCue.create({
        data: {
          revisionId,
          sourceAudioAssetId,
          groupId,
          suggestedStartMs: audio.suggestedStartMs,
          suggestedEndMs: audio.suggestedEndMs,
          confidence: mapping.questions.find((question) => question.groupKey && groupKey.endsWith(`:${question.groupKey}`))?.confidence,
          reviewStatus: "NEEDS_REVIEW",
        },
      });
    }

    await tx.examRevision.update({
      where: { id: revisionId },
      data: { status: "READY_FOR_REVIEW", failureCode: null, failureMessage: null },
    });
  }, { timeout: 30_000 });
}

export async function processImportExamJob(job: ExamJob): Promise<"COMPLETED" | "WAITING_EXTERNAL"> {
  const input = parseJobInput<ImportInput>(job);
  const revision = await prisma.examRevision.findUnique({ where: { id: job.revisionId }, include: { exam: true } });
  if (!revision) throw new Error("MISSING_REVISION: Exam revision không tồn tại");
  if (revision.status === "READY_FOR_REVIEW") {
    const artifactCount = await prisma.examAsset.count({
      where: { revisionId: revision.id, status: "READY", kind: { in: ["PDF_STRUCTURE", "STT_NORMALIZED", "AI_MAPPING"] } },
    });
    if (artifactCount >= 3) {
      await updateExamJob(job.id, { stage: "ready_for_review", progress: 99 });
      return "COMPLETED";
    }
  }
  const assets = await prisma.examAsset.findMany({ where: { id: { in: [input.pdfAssetId, input.audioAssetId] }, revisionId: revision.id, status: "READY" } });
  const pdfAsset = assets.find((asset) => asset.id === input.pdfAssetId && asset.kind === "SOURCE_PDF");
  const audioAsset = assets.find((asset) => asset.id === input.audioAssetId && asset.kind === "SOURCE_AUDIO");
  if (!pdfAsset || !audioAsset) throw new Error("MISSING_SOURCE: PDF hoặc audio source không tồn tại");

  const directory = await mkdtemp(path.join(tmpdir(), `linguacraft-exam-${job.id}-`));
  const pdfPath = path.join(directory, "source.pdf");
  const audioExtension = path.extname(audioAsset.originalFilename ?? "") || ".mp3";
  const audioPath = path.join(directory, `source${audioExtension}`);
  const pdfJsonPath = path.join(directory, "pdf-structure.json");
  const sttJsonPath = path.join(directory, "stt-normalized.json");
  const mappingPath = path.join(directory, "ai-mapping.json");

  try {
    await prisma.examRevision.update({ where: { id: revision.id }, data: { status: "PROCESSING" } });
    await updateExamJob(job.id, { stage: "processing_pdf", progress: 5 });
    let pdf = await loadCheckpoint({
      revisionId: revision.id,
      kind: "PDF_STRUCTURE",
      destination: pdfJsonPath,
      parse: (value) => examPdfStructureSchema.parse(value),
    });
    if (pdf?.imageExtractionVersion === 1) {
      console.info(JSON.stringify({ event: "exam_checkpoint_reused", jobId: job.id, kind: "PDF_STRUCTURE" }));
    } else {
      await s3Service.downloadToFile(pdfAsset.objectKey, pdfPath);
      const parsed = await parseExamPdfWithImages(await readFile(pdfPath));
      const imageAssets = await persistExtractedExamImages({
        examId: revision.examId,
        revisionId: revision.id,
        revisionVersion: revision.version,
        images: parsed.images,
      });
      const assetIdBySourceId = new Map(imageAssets.flatMap((asset) => {
        const metadata = asset.metadata && typeof asset.metadata === "object" && !Array.isArray(asset.metadata)
          ? asset.metadata as Record<string, unknown>
          : null;
        const sourceId = typeof metadata?.sourceId === "string" ? metadata.sourceId : null;
        return sourceId ? [[sourceId, asset.id] as const] : [];
      }));
      pdf = examPdfStructureSchema.parse({
        ...parsed.structure,
        pages: parsed.structure.pages.map((page) => ({
          ...page,
          images: page.images.map((image) => ({ ...image, assetId: assetIdBySourceId.get(image.id) ?? null })),
        })),
      });
      await persistExamProcessingArtifact({
        jobId: job.id,
        examId: revision.examId,
        revisionId: revision.id,
        revisionVersion: revision.version,
        kind: "PDF_STRUCTURE",
        filename: "pdf-structure.json",
        payload: pdf,
      });
    }

    await updateExamJob(job.id, { stage: "transcribing_audio", progress: 25 });
    let transcript = await loadCheckpoint({
      revisionId: revision.id,
      kind: "STT_NORMALIZED",
      destination: sttJsonPath,
      parse: (value) => normalizedTranscriptSchema.parse(value),
    });
    if (transcript) {
      console.info(JSON.stringify({ event: "exam_checkpoint_reused", jobId: job.id, kind: "STT_NORMALIZED" }));
    } else {
      const provider = process.env.EXAM_STT_PROVIDER?.trim()
        || (process.env.DEEPGRAM_API_KEY?.trim() ? "deepgram" : "faster-whisper");
      if (provider === "deepgram") {
        await updateExamJob(job.id, { stage: "submitting_to_deepgram", progress: 30 });
        const callbackCredential = createDeepgramCallbackToken();
        const model = process.env.DEEPGRAM_EXAM_MODEL?.trim() || "nova-3";
        const pending: DeepgramPendingRequest = {
          provider: "deepgram",
          requestId: null,
          callbackTokenHash: callbackCredential.hash,
          submittedAt: null,
          model,
        };
        await prisma.examJob.update({
          where: { id: job.id },
          data: { input: asJson({ ...input, deepgram: pending }) },
        });
        const sourceUrlTtl = Number(process.env.DEEPGRAM_SOURCE_URL_TTL_SECONDS) || 4 * 60 * 60;
        const sourceUrl = await s3Service.getPresignedUrl(audioAsset.objectKey, sourceUrlTtl);
        const accepted = await submitDeepgramUrlTranscription({
          jobId: job.id,
          sourceUrl,
          callbackToken: callbackCredential.token,
        });
        const submitted: DeepgramPendingRequest = {
          ...pending,
          requestId: accepted.requestId,
          submittedAt: new Date().toISOString(),
          model: accepted.model,
        };
        await prisma.$transaction(async (tx) => {
          const storedTranscript = await tx.examAsset.findFirst({
            where: { revisionId: revision.id, kind: "STT_NORMALIZED", status: "READY" },
            select: { id: true },
          });
          const current = await tx.examJob.findUnique({ where: { id: job.id }, select: { input: true } });
          const currentInput = current?.input && typeof current.input === "object" && !Array.isArray(current.input)
            ? current.input as Record<string, unknown>
            : input;
          await tx.examJob.update({
            where: { id: job.id },
            data: {
              input: asJson({ ...currentInput, deepgram: submitted }),
              status: storedTranscript ? undefined : "WAITING_EXTERNAL",
              stage: storedTranscript ? undefined : "waiting_for_deepgram_callback",
              progress: storedTranscript ? undefined : 40,
              lockedAt: storedTranscript ? undefined : null,
              lockedBy: storedTranscript ? undefined : null,
              heartbeatAt: new Date(),
            },
          });
        });
        console.info(JSON.stringify({ event: "exam_deepgram_submitted", jobId: job.id, requestId: accepted.requestId, model: accepted.model }));
        return "WAITING_EXTERNAL";
      }
      if (provider !== "faster-whisper") throw new Error(`INVALID_STT_PROVIDER: ${provider}`);
      await s3Service.downloadToFile(audioAsset.objectKey, audioPath);
      const python = process.env.PYTHON_EXECUTABLE?.trim() || "python3";
      const script = path.join(process.cwd(), "scripts", "exam-stt", "transcribe.py");
      const sttStarted = Date.now();
      await runProcess(python, [script, audioPath, sttJsonPath], Number(process.env.EXAM_STT_TIMEOUT_MS) || DEFAULT_STT_TIMEOUT_MS, job.id);
      transcript = normalizedTranscriptSchema.parse(JSON.parse(await readFile(sttJsonPath, "utf8")));
      console.info(JSON.stringify({ event: "exam_stt_completed", provider, jobId: job.id, durationMs: transcript.durationMs, segments: transcript.segments.length, processingTimeMs: Date.now() - sttStarted }));
      await persistExamProcessingArtifact({
        jobId: job.id,
        examId: revision.examId,
        revisionId: revision.id,
        revisionVersion: revision.version,
        kind: "STT_NORMALIZED",
        filename: "stt-normalized.json",
        payload: transcript,
        metadata: { provider },
      });
    }
    await prisma.examAsset.update({ where: { id: audioAsset.id }, data: { durationMs: transcript.durationMs } });

    await updateExamJob(job.id, { stage: "ai_mapping", progress: 70 });
    let mapping = await loadCheckpoint({
      revisionId: revision.id,
      kind: "AI_MAPPING",
      destination: mappingPath,
      parse: (value) => validateExamMappingSemantics(examMappingSchema.parse(value)),
    });
    if (mapping && (mapping.imageMappingVersion === 1 || pdf.pages.every((page) => page.images.length === 0))) {
      console.info(JSON.stringify({ event: "exam_checkpoint_reused", jobId: job.id, kind: "AI_MAPPING" }));
    } else {
      mapping = examMappingSchema.parse(await mapExamDraft(pdf, transcript, revision.exam.hskLevel));
      await persistExamProcessingArtifact({
        jobId: job.id,
        examId: revision.examId,
        revisionId: revision.id,
        revisionVersion: revision.version,
        kind: "AI_MAPPING",
        filename: "ai-mapping.json",
        payload: mapping,
      });
    }

    await updateExamJob(job.id, { stage: "generating_draft", progress: 90 });
    await replaceDraft(revision.id, audioAsset.id, mapping, pdf);
    await updateExamJob(job.id, { stage: "ready_for_review", progress: 99 });
    return "COMPLETED";
  } catch (error) {
    await prisma.examRevision.update({
      where: { id: revision.id },
      data: { status: "FAILED", failureCode: "IMPORT_FAILED", failureMessage: (error instanceof Error ? error.message : String(error)).slice(0, 2000) },
    }).catch(() => undefined);
    throw error;
  } finally {
    await rm(directory, { recursive: true, force: true }).catch((error) => {
      console.error(JSON.stringify({ event: "exam_temp_cleanup_failed", jobId: job.id, error: String(error) }));
    });
  }
}

async function ffprobeDuration(filePath: string, jobId: string): Promise<number> {
  const child = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath], { shell: false, stdio: ["ignore", "pipe", "pipe"] });
  const stdout: Buffer[] = [];
  child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => { child.kill("SIGKILL"); reject(new Error("ffprobe timed out")); }, 30_000);
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code === 0) resolve();
      else reject(new Error(`ffprobe exited with code ${code}`));
    });
  });
  await heartbeatExamJob(jobId);
  const seconds = Number(Buffer.concat(stdout).toString("utf8").trim());
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("INVALID_GENERATED_AUDIO: Không đọc được duration");
  return Math.round(seconds * 1000);
}

export async function processGenerateAudioJob(job: ExamJob): Promise<"SUCCEEDED" | "PARTIAL_FAILURE"> {
  const revision = await prisma.examRevision.findUnique({ where: { id: job.revisionId }, include: { exam: true } });
  if (!revision || !["VERIFIED", "GENERATING_AUDIO", "READY_TO_PREVIEW"].includes(revision.status)) {
    throw new Error("INVALID_REVISION_STATE: Exam chưa verify");
  }
  const regenerateInput = (job.input && typeof job.input === "object" && !Array.isArray(job.input) ? job.input : {}) as RegenerateInput;
  const cues = await prisma.examAudioCue.findMany({
    where: {
      revisionId: revision.id,
      id: regenerateInput.cueId ? regenerateInput.cueId : undefined,
      reviewStatus: "VERIFIED",
      verifiedStartMs: { not: null },
      verifiedEndMs: { not: null },
    },
    include: { sourceAudioAsset: true },
    orderBy: { createdAt: "asc" },
  });
  if (cues.length === 0) throw new Error("INVALID_AUDIO_CUES: Không có audio boundary đã verify");

  await prisma.examRevision.update({ where: { id: revision.id }, data: { status: "GENERATING_AUDIO" } });
  const directory = await mkdtemp(path.join(tmpdir(), `linguacraft-clips-${job.id}-`));
  const sourcePaths = new Map<string, string>();
  let failed = 0;
  try {
    for (const [index, cue] of cues.entries()) {
      await updateExamJob(job.id, { stage: "generating_audio_clips", progress: 5 + Math.round((index / cues.length) * 90) });
      const startMs = cue.verifiedStartMs!;
      const endMs = cue.verifiedEndMs!;
      const durationMs = endMs - startMs;
      if (startMs < 0 || durationMs <= 0 || (cue.sourceAudioAsset.durationMs && endMs > cue.sourceAudioAsset.durationMs)) {
        failed += 1;
        continue;
      }
      const kind = cue.groupId ? "GROUP" : cue.partId ? "PART" : "QUESTION";
      const objectKey = `exams/${revision.examId}/revisions/${revision.version}/generated/cues/${cue.id}/boundary-${cue.boundaryRevision}.mp3`;
      const existing = await prisma.examGeneratedAudio.findUnique({
        where: { cueId_kind_boundaryRevision: { cueId: cue.id, kind, boundaryRevision: cue.boundaryRevision } },
      });
      if (existing?.status === "READY" && await s3Service.exists(existing.objectKey)) continue;
      const artifact = await prisma.examGeneratedAudio.upsert({
        where: { cueId_kind_boundaryRevision: { cueId: cue.id, kind, boundaryRevision: cue.boundaryRevision } },
        create: { cueId: cue.id, kind, boundaryRevision: cue.boundaryRevision, objectKey, status: "GENERATING" },
        update: { status: "GENERATING", error: null },
      });
      try {
        let sourcePath = sourcePaths.get(cue.sourceAudioAssetId);
        if (!sourcePath) {
          sourcePath = path.join(directory, `source-${cue.sourceAudioAssetId}${path.extname(cue.sourceAudioAsset.originalFilename ?? "") || ".mp3"}`);
          await s3Service.downloadToFile(cue.sourceAudioAsset.objectKey, sourcePath);
          sourcePaths.set(cue.sourceAudioAssetId, sourcePath);
        }
        const outputPath = path.join(directory, `${cue.id}-${cue.boundaryRevision}.mp3`);
        await runProcess("ffmpeg", [
          "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
          "-i", sourcePath,
          "-ss", (startMs / 1000).toFixed(3),
          "-t", (durationMs / 1000).toFixed(3),
          "-vn", "-c:a", "libmp3lame", "-q:a", "2", outputPath,
        ], Number(process.env.EXAM_FFMPEG_TIMEOUT_MS) || DEFAULT_FFMPEG_TIMEOUT_MS, job.id);
        const [outputStat, actualDurationMs, checksum] = await Promise.all([stat(outputPath), ffprobeDuration(outputPath, job.id), hashFile(outputPath)]);
        if (outputStat.size === 0 || Math.abs(actualDurationMs - durationMs) > 1_500) throw new Error("INVALID_GENERATED_AUDIO: Clip duration lệch quá mức");
        await s3Service.uploadFile({ key: objectKey, filePath: outputPath, contentType: "audio/mpeg", cacheControl: "private, max-age=31536000, immutable" });
        await prisma.examGeneratedAudio.update({
          where: { id: artifact.id },
          data: { status: "READY", sizeBytes: BigInt(outputStat.size), durationMs: actualDurationMs, checksum, generatedAt: new Date(), error: null },
        });
      } catch (error) {
        failed += 1;
        await prisma.examGeneratedAudio.update({
          where: { id: artifact.id },
          data: { status: "FAILED", error: (error instanceof Error ? error.message : String(error)).slice(0, 1000) },
        });
      }
    }
    await prisma.examRevision.update({
      where: { id: revision.id },
      data: { status: failed === 0 ? "READY_TO_PREVIEW" : "VERIFIED" },
    });
    return failed === 0 ? "SUCCEEDED" : "PARTIAL_FAILURE";
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}
