CREATE TABLE "tenant_chapters" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenant_chapters_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tenant_chapters_tenantId_id_key" ON "tenant_chapters"("tenantId", "id");
CREATE INDEX "tenant_chapters_tenantId_courseId_sortOrder_idx" ON "tenant_chapters"("tenantId", "courseId", "sortOrder");
ALTER TABLE "tenant_chapters" ADD CONSTRAINT "tenant_chapters_tenantId_courseId_fkey" FOREIGN KEY ("tenantId", "courseId") REFERENCES "tenant_courses"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "tenant_lessons" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "chapterId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT,
  "durationMins" INTEGER NOT NULL DEFAULT 15,
  "required" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenant_lessons_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "tenant_lessons_tenantId_chapterId_sortOrder_idx" ON "tenant_lessons"("tenantId", "chapterId", "sortOrder");
ALTER TABLE "tenant_lessons" ADD CONSTRAINT "tenant_lessons_tenantId_chapterId_fkey" FOREIGN KEY ("tenantId", "chapterId") REFERENCES "tenant_chapters"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
