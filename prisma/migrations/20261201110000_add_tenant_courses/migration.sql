CREATE TABLE "tenant_courses" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "languageCode" TEXT NOT NULL,
  "levelLabel" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenant_courses_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "tenant_courses_tenantId_createdAt_idx" ON "tenant_courses"("tenantId", "createdAt");
CREATE UNIQUE INDEX "tenant_courses_tenantId_id_key" ON "tenant_courses"("tenantId", "id");
ALTER TABLE "tenant_courses" ADD CONSTRAINT "tenant_courses_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
