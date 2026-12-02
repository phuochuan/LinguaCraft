CREATE TABLE "tenant_lesson_progress" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "enrollmentId" TEXT NOT NULL,
  "lessonId" TEXT NOT NULL,
  "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_lesson_progress_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tenant_lesson_progress_tenantId_enrollmentId_lessonId_key"
  ON "tenant_lesson_progress"("tenantId", "enrollmentId", "lessonId");
CREATE INDEX "tenant_lesson_progress_tenantId_classId_enrollmentId_idx"
  ON "tenant_lesson_progress"("tenantId", "classId", "enrollmentId");
ALTER TABLE "tenant_lesson_progress" ADD CONSTRAINT "tenant_lesson_progress_enrollment_fkey"
  FOREIGN KEY ("tenantId", "classId", "enrollmentId")
  REFERENCES "tenant_enrollments"("tenantId", "classId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
