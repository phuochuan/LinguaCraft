ALTER TABLE "tenant_courses" ADD COLUMN "publishedRevisionId" TEXT;
ALTER TABLE "tenant_classes" ADD COLUMN "courseRevisionId" TEXT;

CREATE TABLE "tenant_course_revisions" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "publishedById" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tenant_course_revisions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tenant_course_revisions_tenantId_courseId_version_key" ON "tenant_course_revisions"("tenantId", "courseId", "version");
CREATE UNIQUE INDEX "tenant_course_revisions_tenantId_courseId_id_key" ON "tenant_course_revisions"("tenantId", "courseId", "id");
CREATE INDEX "tenant_course_revisions_tenantId_publishedAt_idx" ON "tenant_course_revisions"("tenantId", "publishedAt");

ALTER TABLE "tenant_course_revisions" ADD CONSTRAINT "tenant_course_revisions_tenantId_courseId_fkey"
  FOREIGN KEY ("tenantId", "courseId") REFERENCES "tenant_courses"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_course_revisions" ADD CONSTRAINT "tenant_course_revisions_publishedById_fkey"
  FOREIGN KEY ("publishedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_classes" ADD CONSTRAINT "tenant_classes_tenantId_courseId_courseRevisionId_fkey"
  FOREIGN KEY ("tenantId", "courseId", "courseRevisionId") REFERENCES "tenant_course_revisions"("tenantId", "courseId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
