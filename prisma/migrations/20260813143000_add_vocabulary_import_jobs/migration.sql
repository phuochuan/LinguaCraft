CREATE TYPE "VocabularyImportJobStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');

CREATE TABLE "vocabulary_import_jobs" (
    "id" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "originalFilename" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "resultPath" TEXT,
    "status" "VocabularyImportJobStatus" NOT NULL DEFAULT 'QUEUED',
    "stage" TEXT NOT NULL DEFAULT 'queued',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vocabulary_import_jobs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "vocabulary_import_jobs_status_createdAt_idx"
ON "vocabulary_import_jobs"("status", "createdAt");

CREATE INDEX "vocabulary_import_jobs_teacherId_createdAt_idx"
ON "vocabulary_import_jobs"("teacherId", "createdAt");

CREATE INDEX "vocabulary_import_jobs_expiresAt_idx"
ON "vocabulary_import_jobs"("expiresAt");

ALTER TABLE "vocabulary_import_jobs"
ADD CONSTRAINT "vocabulary_import_jobs_lessonId_fkey"
FOREIGN KEY ("lessonId") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "vocabulary_import_jobs"
ADD CONSTRAINT "vocabulary_import_jobs_teacherId_fkey"
FOREIGN KEY ("teacherId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
