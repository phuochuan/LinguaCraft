-- CreateEnum
CREATE TYPE "ExamRevisionStatus" AS ENUM ('UPLOADING', 'QUEUED', 'PROCESSING', 'READY_FOR_REVIEW', 'VERIFIED', 'GENERATING_AUDIO', 'READY_TO_PREVIEW', 'PUBLISHED', 'FAILED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "ExamSectionType" AS ENUM ('LISTENING', 'READING', 'WRITING');

-- CreateEnum
CREATE TYPE "ExamQuestionType" AS ENUM ('SINGLE_CHOICE', 'TRUE_FALSE', 'IMAGE_CHOICE', 'FILL_BLANK_CHOICE', 'FILL_BLANK_TEXT', 'MATCHING', 'SENTENCE_ORDERING');

-- CreateEnum
CREATE TYPE "ExamReviewStatus" AS ENUM ('UNREVIEWED', 'NEEDS_REVIEW', 'VERIFIED');

-- CreateEnum
CREATE TYPE "ExamAssetKind" AS ENUM ('SOURCE_PDF', 'SOURCE_AUDIO', 'EXTRACTED_IMAGE', 'PDF_STRUCTURE', 'STT_NORMALIZED', 'AI_MAPPING');

-- CreateEnum
CREATE TYPE "ExamAssetStatus" AS ENUM ('UPLOADING', 'READY', 'FAILED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "ExamGeneratedAudioKind" AS ENUM ('QUESTION', 'GROUP', 'PART');

-- CreateEnum
CREATE TYPE "ExamGeneratedAudioStatus" AS ENUM ('PENDING', 'GENERATING', 'READY', 'FAILED', 'STALE');

-- CreateEnum
CREATE TYPE "ExamJobType" AS ENUM ('IMPORT_EXAM', 'GENERATE_EXAM_AUDIO', 'REGENERATE_QUESTION_AUDIO', 'REGENERATE_GROUP_AUDIO', 'REGENERATE_PART_AUDIO');

-- CreateEnum
CREATE TYPE "ExamJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'PARTIAL_FAILURE', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ExamAttemptMode" AS ENUM ('LEARNING', 'EXAM');

-- CreateEnum
CREATE TYPE "ExamAttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'EXPIRED', 'ABANDONED');

-- CreateTable
CREATE TABLE "exams" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "hskLevel" "HskLevel" NOT NULL,
    "createdById" TEXT NOT NULL,
    "publishedRevisionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_revisions" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "ExamRevisionStatus" NOT NULL DEFAULT 'UPLOADING',
    "verificationRevision" INTEGER NOT NULL DEFAULT 0,
    "failureCode" TEXT,
    "failureMessage" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_assets" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "revisionId" TEXT,
    "kind" "ExamAssetKind" NOT NULL,
    "status" "ExamAssetStatus" NOT NULL DEFAULT 'UPLOADING',
    "objectKey" TEXT NOT NULL,
    "originalFilename" TEXT,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "checksum" TEXT,
    "etag" TEXT,
    "durationMs" INTEGER,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "supersededAt" TIMESTAMP(3),

    CONSTRAINT "exam_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_sections" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "type" "ExamSectionType" NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_parts" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_question_groups" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "partId" TEXT NOT NULL,
    "title" TEXT,
    "passage" TEXT,
    "transcript" TEXT,
    "sortOrder" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION,
    "reviewStatus" "ExamReviewStatus" NOT NULL DEFAULT 'UNREVIEWED',
    "sourceRefs" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_question_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_questions" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "partId" TEXT NOT NULL,
    "groupId" TEXT,
    "number" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "questionType" "ExamQuestionType" NOT NULL,
    "questionText" TEXT,
    "transcript" TEXT,
    "answerSpec" JSONB,
    "explanation" TEXT,
    "confidence" DOUBLE PRECISION,
    "reviewStatus" "ExamReviewStatus" NOT NULL DEFAULT 'UNREVIEWED',
    "sourceRefs" JSONB,
    "contentVersion" INTEGER NOT NULL DEFAULT 1,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_question_options" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "text" TEXT,
    "imageAssetId" TEXT,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_question_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_audio_cues" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "sourceAudioAssetId" TEXT NOT NULL,
    "questionId" TEXT,
    "groupId" TEXT,
    "partId" TEXT,
    "suggestedStartMs" INTEGER,
    "suggestedEndMs" INTEGER,
    "verifiedStartMs" INTEGER,
    "verifiedEndMs" INTEGER,
    "boundaryRevision" INTEGER NOT NULL DEFAULT 0,
    "confidence" DOUBLE PRECISION,
    "reviewStatus" "ExamReviewStatus" NOT NULL DEFAULT 'UNREVIEWED',
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_audio_cues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_generated_audio" (
    "id" TEXT NOT NULL,
    "cueId" TEXT NOT NULL,
    "kind" "ExamGeneratedAudioKind" NOT NULL,
    "boundaryRevision" INTEGER NOT NULL,
    "status" "ExamGeneratedAudioStatus" NOT NULL DEFAULT 'PENDING',
    "objectKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'audio/mpeg',
    "sizeBytes" BIGINT,
    "checksum" TEXT,
    "durationMs" INTEGER,
    "error" TEXT,
    "generatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_generated_audio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_jobs" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "type" "ExamJobType" NOT NULL,
    "status" "ExamJobStatus" NOT NULL DEFAULT 'QUEUED',
    "stage" TEXT NOT NULL DEFAULT 'queued',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "runAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "lockedBy" TEXT,
    "heartbeatAt" TIMESTAMP(3),
    "dedupeKey" TEXT NOT NULL,
    "input" JSONB,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_attempts" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mode" "ExamAttemptMode" NOT NULL,
    "status" "ExamAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "retryOfAttemptId" TEXT,
    "questionFilter" JSONB,
    "currentSectionId" TEXT,
    "currentQuestionId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "score" DOUBLE PRECISION,
    "correctCount" INTEGER,
    "totalQuestions" INTEGER,
    "sectionScores" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_attempt_answers" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "answer" JSONB NOT NULL,
    "isCorrect" BOOLEAN,
    "awardedPoints" DOUBLE PRECISION,
    "timeSpentMs" INTEGER NOT NULL DEFAULT 0,
    "checkedAt" TIMESTAMP(3),
    "answeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_attempt_answers_pkey" PRIMARY KEY ("id")
);

-- Domain invariants that Prisma cannot express directly.
ALTER TABLE "exam_audio_cues"
  ADD CONSTRAINT "exam_audio_cues_exactly_one_owner_check"
  CHECK (num_nonnulls("questionId", "groupId", "partId") = 1),
  ADD CONSTRAINT "exam_audio_cues_suggested_range_check"
  CHECK (("suggestedStartMs" IS NULL AND "suggestedEndMs" IS NULL) OR
         ("suggestedStartMs" >= 0 AND "suggestedEndMs" > "suggestedStartMs")),
  ADD CONSTRAINT "exam_audio_cues_verified_range_check"
  CHECK (("verifiedStartMs" IS NULL AND "verifiedEndMs" IS NULL) OR
         ("verifiedStartMs" >= 0 AND "verifiedEndMs" > "verifiedStartMs"));

ALTER TABLE "exam_jobs"
  ADD CONSTRAINT "exam_jobs_progress_check" CHECK ("progress" BETWEEN 0 AND 100),
  ADD CONSTRAINT "exam_jobs_attempt_check" CHECK ("attempt" >= 0 AND "maxAttempts" > 0);

-- CreateIndex
CREATE UNIQUE INDEX "exams_slug_key" ON "exams"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "exams_publishedRevisionId_key" ON "exams"("publishedRevisionId");

-- CreateIndex
CREATE INDEX "exams_hskLevel_createdAt_idx" ON "exams"("hskLevel", "createdAt");

-- CreateIndex
CREATE INDEX "exam_revisions_status_updatedAt_idx" ON "exam_revisions"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "exam_revisions_examId_version_key" ON "exam_revisions"("examId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "exam_assets_objectKey_key" ON "exam_assets"("objectKey");

-- CreateIndex
CREATE INDEX "exam_assets_examId_kind_createdAt_idx" ON "exam_assets"("examId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "exam_assets_revisionId_kind_idx" ON "exam_assets"("revisionId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "exam_sections_revisionId_type_key" ON "exam_sections"("revisionId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "exam_sections_revisionId_sortOrder_key" ON "exam_sections"("revisionId", "sortOrder");

-- CreateIndex
CREATE INDEX "exam_parts_revisionId_sortOrder_idx" ON "exam_parts"("revisionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "exam_parts_sectionId_sortOrder_key" ON "exam_parts"("sectionId", "sortOrder");

-- CreateIndex
CREATE INDEX "exam_question_groups_revisionId_reviewStatus_idx" ON "exam_question_groups"("revisionId", "reviewStatus");

-- CreateIndex
CREATE UNIQUE INDEX "exam_question_groups_partId_sortOrder_key" ON "exam_question_groups"("partId", "sortOrder");

-- CreateIndex
CREATE INDEX "exam_questions_revisionId_reviewStatus_idx" ON "exam_questions"("revisionId", "reviewStatus");

-- CreateIndex
CREATE INDEX "exam_questions_sectionId_sortOrder_idx" ON "exam_questions"("sectionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "exam_questions_revisionId_number_key" ON "exam_questions"("revisionId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "exam_questions_revisionId_sortOrder_key" ON "exam_questions"("revisionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "exam_question_options_questionId_key_key" ON "exam_question_options"("questionId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "exam_question_options_questionId_sortOrder_key" ON "exam_question_options"("questionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "exam_audio_cues_questionId_key" ON "exam_audio_cues"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_audio_cues_groupId_key" ON "exam_audio_cues"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_audio_cues_partId_key" ON "exam_audio_cues"("partId");

-- CreateIndex
CREATE INDEX "exam_audio_cues_revisionId_reviewStatus_idx" ON "exam_audio_cues"("revisionId", "reviewStatus");

-- CreateIndex
CREATE INDEX "exam_audio_cues_sourceAudioAssetId_idx" ON "exam_audio_cues"("sourceAudioAssetId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_generated_audio_objectKey_key" ON "exam_generated_audio"("objectKey");

-- CreateIndex
CREATE INDEX "exam_generated_audio_status_updatedAt_idx" ON "exam_generated_audio"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "exam_generated_audio_cueId_kind_boundaryRevision_key" ON "exam_generated_audio"("cueId", "kind", "boundaryRevision");

-- CreateIndex
CREATE UNIQUE INDEX "exam_jobs_dedupeKey_key" ON "exam_jobs"("dedupeKey");

-- CreateIndex
CREATE INDEX "exam_jobs_status_runAfter_createdAt_idx" ON "exam_jobs"("status", "runAfter", "createdAt");

-- CreateIndex
CREATE INDEX "exam_jobs_revisionId_createdAt_idx" ON "exam_jobs"("revisionId", "createdAt");

-- CreateIndex
CREATE INDEX "exam_jobs_heartbeatAt_idx" ON "exam_jobs"("heartbeatAt");

-- CreateIndex
CREATE INDEX "exam_attempts_userId_status_updatedAt_idx" ON "exam_attempts"("userId", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "exam_attempts_examId_userId_createdAt_idx" ON "exam_attempts"("examId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "exam_attempts_revisionId_idx" ON "exam_attempts"("revisionId");

-- CreateIndex
CREATE INDEX "exam_attempt_answers_questionId_idx" ON "exam_attempt_answers"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_attempt_answers_attemptId_questionId_key" ON "exam_attempt_answers"("attemptId", "questionId");

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_publishedRevisionId_fkey" FOREIGN KEY ("publishedRevisionId") REFERENCES "exam_revisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_revisions" ADD CONSTRAINT "exam_revisions_examId_fkey" FOREIGN KEY ("examId") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_assets" ADD CONSTRAINT "exam_assets_examId_fkey" FOREIGN KEY ("examId") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_assets" ADD CONSTRAINT "exam_assets_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "exam_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_sections" ADD CONSTRAINT "exam_sections_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "exam_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_parts" ADD CONSTRAINT "exam_parts_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "exam_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_parts" ADD CONSTRAINT "exam_parts_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "exam_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_question_groups" ADD CONSTRAINT "exam_question_groups_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "exam_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_question_groups" ADD CONSTRAINT "exam_question_groups_partId_fkey" FOREIGN KEY ("partId") REFERENCES "exam_parts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "exam_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "exam_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_partId_fkey" FOREIGN KEY ("partId") REFERENCES "exam_parts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "exam_question_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_question_options" ADD CONSTRAINT "exam_question_options_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "exam_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_question_options" ADD CONSTRAINT "exam_question_options_imageAssetId_fkey" FOREIGN KEY ("imageAssetId") REFERENCES "exam_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_audio_cues" ADD CONSTRAINT "exam_audio_cues_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "exam_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_audio_cues" ADD CONSTRAINT "exam_audio_cues_sourceAudioAssetId_fkey" FOREIGN KEY ("sourceAudioAssetId") REFERENCES "exam_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_audio_cues" ADD CONSTRAINT "exam_audio_cues_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "exam_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_audio_cues" ADD CONSTRAINT "exam_audio_cues_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "exam_question_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_audio_cues" ADD CONSTRAINT "exam_audio_cues_partId_fkey" FOREIGN KEY ("partId") REFERENCES "exam_parts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_audio_cues" ADD CONSTRAINT "exam_audio_cues_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_generated_audio" ADD CONSTRAINT "exam_generated_audio_cueId_fkey" FOREIGN KEY ("cueId") REFERENCES "exam_audio_cues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_jobs" ADD CONSTRAINT "exam_jobs_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "exam_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_examId_fkey" FOREIGN KEY ("examId") REFERENCES "exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "exam_revisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_retryOfAttemptId_fkey" FOREIGN KEY ("retryOfAttemptId") REFERENCES "exam_attempts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attempt_answers" ADD CONSTRAINT "exam_attempt_answers_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "exam_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_attempt_answers" ADD CONSTRAINT "exam_attempt_answers_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "exam_questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
