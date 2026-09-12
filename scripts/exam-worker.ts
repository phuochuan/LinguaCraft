import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import {
  claimNextExamJob,
  completeExamJob,
  failExamJob,
  recoverStaleExamJobs,
} from "../src/lib/exam/job-service";
import { processGenerateAudioJob, processImportExamJob } from "../src/lib/exam/process";

const POLL_INTERVAL_MS = Number(process.env.EXAM_WORKER_POLL_MS) || 1_000;
let stopping = false;
let lastRecoveryAt = 0;

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function processNext(): Promise<boolean> {
  const job = await claimNextExamJob();
  if (!job) return false;
  console.info(JSON.stringify({ event: "exam_job_started", jobId: job.id, type: job.type, attempt: job.attempt }));
  try {
    if (job.type === "IMPORT_EXAM") {
      const outcome = await processImportExamJob(job);
      if (outcome === "WAITING_EXTERNAL") {
        console.info(JSON.stringify({ event: "exam_job_waiting_external", jobId: job.id, type: job.type }));
        return true;
      }
      await completeExamJob(job.id);
    } else {
      const status = await processGenerateAudioJob(job);
      await completeExamJob(job.id, status);
    }
    console.info(JSON.stringify({ event: "exam_job_completed", jobId: job.id, type: job.type }));
  } catch (error) {
    const updated = await failExamJob(job, error);
    console.error(JSON.stringify({
      event: "exam_job_failed",
      jobId: job.id,
      type: job.type,
      retryScheduled: updated.status === "QUEUED",
      error: error instanceof Error ? error.message : String(error),
    }));
  }
  return true;
}

async function main() {
  console.info(JSON.stringify({ event: "exam_worker_started" }));
  while (!stopping) {
    if (Date.now() - lastRecoveryAt > 60_000) {
      const recovered = await recoverStaleExamJobs();
      if (recovered > 0) console.info(JSON.stringify({ event: "exam_jobs_recovered", count: recovered }));
      lastRecoveryAt = Date.now();
    }
    const processed = await processNext();
    if (!processed) await wait(POLL_INTERVAL_MS);
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => { stopping = true; });
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "exam_worker_crashed", error: String(error) }));
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
