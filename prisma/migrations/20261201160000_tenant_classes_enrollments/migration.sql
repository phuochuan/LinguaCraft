CREATE TYPE "TenantClassStatus" AS ENUM ('ACTIVE', 'CLOSED');
CREATE TYPE "TenantEnrollmentStatus" AS ENUM ('ACTIVE', 'WITHDRAWN', 'COMPLETED');

CREATE UNIQUE INDEX "tenant_memberships_tenantId_id_key" ON "tenant_memberships"("tenantId", "id");

CREATE TABLE "tenant_classes" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "teacherMembershipId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "scheduleNote" TEXT,
  "status" "TenantClassStatus" NOT NULL DEFAULT 'ACTIVE',
  "closedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenant_classes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tenant_classes_tenantId_id_key" ON "tenant_classes"("tenantId", "id");
CREATE INDEX "tenant_classes_tenantId_status_idx" ON "tenant_classes"("tenantId", "status");
CREATE INDEX "tenant_classes_tenantId_teacherMembershipId_idx" ON "tenant_classes"("tenantId", "teacherMembershipId");
ALTER TABLE "tenant_classes" ADD CONSTRAINT "tenant_classes_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_classes" ADD CONSTRAINT "tenant_classes_tenantId_courseId_fkey" FOREIGN KEY ("tenantId", "courseId") REFERENCES "tenant_courses"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_classes" ADD CONSTRAINT "tenant_classes_tenantId_teacherMembershipId_fkey" FOREIGN KEY ("tenantId", "teacherMembershipId") REFERENCES "tenant_memberships"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tenant_enrollments" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "studentMembershipId" TEXT NOT NULL,
  "status" "TenantEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leftAt" TIMESTAMP(3),
  "leaveReason" TEXT,
  "transferredFromId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenant_enrollments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "tenant_enrollments_tenantId_classId_status_idx" ON "tenant_enrollments"("tenantId", "classId", "status");
CREATE INDEX "tenant_enrollments_tenantId_studentMembershipId_status_idx" ON "tenant_enrollments"("tenantId", "studentMembershipId", "status");
CREATE INDEX "tenant_enrollments_transferredFromId_idx" ON "tenant_enrollments"("transferredFromId");
CREATE UNIQUE INDEX "tenant_enrollments_one_active_per_class_student" ON "tenant_enrollments"("classId", "studentMembershipId") WHERE "status" = 'ACTIVE';
ALTER TABLE "tenant_enrollments" ADD CONSTRAINT "tenant_enrollments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_enrollments" ADD CONSTRAINT "tenant_enrollments_tenantId_classId_fkey" FOREIGN KEY ("tenantId", "classId") REFERENCES "tenant_classes"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_enrollments" ADD CONSTRAINT "tenant_enrollments_tenantId_studentMembershipId_fkey" FOREIGN KEY ("tenantId", "studentMembershipId") REFERENCES "tenant_memberships"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
