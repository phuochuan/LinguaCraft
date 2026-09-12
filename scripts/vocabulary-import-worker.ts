import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { refineVocabularyWithDeepSeek } from "../src/lib/vocabulary-import/deepseek-refiner";
import {
  claimNextVocabularyImportJob,
  cleanupExpiredVocabularyImportJobs,
  completeVocabularyImportJob,
  failVocabularyImportJob,
  readVocabularyImportJobPdf,
  updateVocabularyImportJob,
} from "../src/lib/vocabulary-import/job-service";
import { parsePdfVocabulary } from "../src/lib/vocabulary-import/pdf-vocabulary-parser";

const POLL_INTERVAL_MS = 1_000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1_000;
const runOnce = process.argv.includes("--once");
let stopping = false;
let lastCleanupAt = 0;

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function processNextJob(): Promise<boolean> {
  const job = await claimNextVocabularyImportJob();
  if (!job) return false;

  console.log(JSON.stringify({ level: "info", event: "vocabulary_import_started", jobId: job.id }));
  try {
    const pdf = await readVocabularyImportJobPdf(job);
    const parsed = await parsePdfVocabulary(pdf);
    await updateVocabularyImportJob(job.id, {
      stage: "refining_vocabulary",
      progress: 45,
    });

    const vocabularies = await refineVocabularyWithDeepSeek(parsed.vocabularies, {
      timeoutMs: 150_000,
      sourcePages: parsed.pages,
      onProgress: async ({ completed, total }) => {
        await updateVocabularyImportJob(job.id, {
          stage: "refining_vocabulary",
          progress: 45 + Math.round((completed / total) * 45),
        });
      },
    });

    await updateVocabularyImportJob(job.id, { stage: "preparing_preview", progress: 95 });
    await completeVocabularyImportJob(job.id, {
      totalPages: parsed.totalPages,
      errors: parsed.errors,
      vocabularies,
    });
    console.log(JSON.stringify({
      level: "info",
      event: "vocabulary_import_completed",
      jobId: job.id,
      vocabularyCount: vocabularies.length,
    }));
  } catch (error) {
    await failVocabularyImportJob(job.id, error);
    console.error(JSON.stringify({
      level: "error",
      event: "vocabulary_import_failed",
      jobId: job.id,
      error: error instanceof Error ? error.message : String(error),
    }));
  }
  return true;
}

async function main() {
  console.log(JSON.stringify({ level: "info", event: "vocabulary_import_worker_started" }));
  while (!stopping) {
    if (Date.now() - lastCleanupAt >= CLEANUP_INTERVAL_MS) {
      const removed = await cleanupExpiredVocabularyImportJobs();
      if (removed > 0) console.log(JSON.stringify({ level: "info", event: "vocabulary_import_cleanup", removed }));
      lastCleanupAt = Date.now();
    }

    const processed = await processNextJob();
    if (runOnce) break;
    if (!processed) await wait(POLL_INTERVAL_MS);
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => { stopping = true; });
}

main()
  .catch((error) => {
    console.error(JSON.stringify({ level: "error", event: "vocabulary_import_worker_crashed", error: String(error) }));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
