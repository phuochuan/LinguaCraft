CREATE UNIQUE INDEX "tenant_classes_tenantId_id_courseId_courseRevisionId_key"
  ON "tenant_classes"("tenantId", "id", "courseId", "courseRevisionId");
CREATE UNIQUE INDEX "tenant_enrollments_tenantId_classId_id_key"
  ON "tenant_enrollments"("tenantId", "classId", "id");

CREATE TABLE "tenant_assignments" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "courseRevisionId" TEXT NOT NULL,
  "createdByMembershipId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "instructions" TEXT NOT NULL,
  "dueAt" TIMESTAMP(3) NOT NULL,
  "allowLate" BOOLEAN NOT NULL DEFAULT false,
  "maxAttempts" INTEGER NOT NULL DEFAULT 1,
  "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tenant_assignments_maxAttempts_check" CHECK ("maxAttempts" BETWEEN 1 AND 10)
);

CREATE UNIQUE INDEX "tenant_assignments_tenantId_classId_id_key" ON "tenant_assignments"("tenantId", "classId", "id");
CREATE INDEX "tenant_assignments_tenantId_classId_dueAt_idx" ON "tenant_assignments"("tenantId", "classId", "dueAt");
ALTER TABLE "tenant_assignments" ADD CONSTRAINT "tenant_assignments_class_fkey"
  FOREIGN KEY ("tenantId", "classId", "courseId", "courseRevisionId") REFERENCES "tenant_classes"("tenantId", "id", "courseId", "courseRevisionId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_assignments" ADD CONSTRAINT "tenant_assignments_revision_fkey"
  FOREIGN KEY ("tenantId", "courseId", "courseRevisionId") REFERENCES "tenant_course_revisions"("tenantId", "courseId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_assignments" ADD CONSTRAINT "tenant_assignments_author_fkey"
  FOREIGN KEY ("tenantId", "createdByMembershipId") REFERENCES "tenant_memberships"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TYPE "TenantSubmissionStatus" AS ENUM ('SUBMITTED', 'GRADED');
CREATE TABLE "tenant_submissions" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "assignmentId" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "attempt" INTEGER NOT NULL,
  "status" "TenantSubmissionStatus" NOT NULL DEFAULT 'SUBMITTED',
  "textContent" TEXT NOT NULL,
  "isLate" BOOLEAN NOT NULL DEFAULT false,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_submissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tenant_submissions_attempt_check" CHECK ("attempt" BETWEEN 1 AND 10)
);

CREATE UNIQUE INDEX "tenant_submissions_tenantId_assignmentId_enrollmentId_attempt_key" ON "tenant_submissions"("tenantId", "assignmentId", "enrollmentId", "attempt");
CREATE UNIQUE INDEX "tenant_submissions_tenantId_assignmentId_id_key" ON "tenant_submissions"("tenantId", "assignmentId", "id");
CREATE INDEX "tenant_submissions_tenantId_classId_status_idx" ON "tenant_submissions"("tenantId", "classId", "status");
ALTER TABLE "tenant_submissions" ADD CONSTRAINT "tenant_submissions_assignment_fkey"
  FOREIGN KEY ("tenantId", "classId", "assignmentId") REFERENCES "tenant_assignments"("tenantId", "classId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_submissions" ADD CONSTRAINT "tenant_submissions_enrollment_fkey"
  FOREIGN KEY ("tenantId", "classId", "enrollmentId") REFERENCES "tenant_enrollments"("tenantId", "classId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tenant_grade_revisions" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "assignmentId" TEXT NOT NULL,
  "submissionId" TEXT NOT NULL,
  "gradedByMembershipId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "score" DECIMAL(4,2) NOT NULL,
  "passed" BOOLEAN NOT NULL,
  "feedback" TEXT,
  "reason" TEXT,
  "reassign" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_grade_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tenant_grade_revisions_score_check" CHECK ("score" BETWEEN 0 AND 10)
);

CREATE UNIQUE INDEX "tenant_grade_revisions_tenantId_submissionId_revision_key" ON "tenant_grade_revisions"("tenantId", "submissionId", "revision");
CREATE INDEX "tenant_grade_revisions_tenantId_assignmentId_createdAt_idx" ON "tenant_grade_revisions"("tenantId", "assignmentId", "createdAt");
ALTER TABLE "tenant_grade_revisions" ADD CONSTRAINT "tenant_grade_revisions_submission_fkey"
  FOREIGN KEY ("tenantId", "assignmentId", "submissionId") REFERENCES "tenant_submissions"("tenantId", "assignmentId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_grade_revisions" ADD CONSTRAINT "tenant_grade_revisions_grader_fkey"
  FOREIGN KEY ("tenantId", "gradedByMembershipId") REFERENCES "tenant_memberships"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
