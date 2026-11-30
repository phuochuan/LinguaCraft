-- Additive SaaS foundation. Existing global learning tables are untouched.
CREATE TYPE "TenantType" AS ENUM ('PERSONAL', 'ORGANIZATION');
CREATE TYPE "TenantStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'ARCHIVED');
CREATE TYPE "TenantBillingStatus" AS ENUM ('TRIAL', 'ACTIVE', 'PAST_DUE', 'RESTRICTED', 'CANCELED');
CREATE TYPE "TenantPlan" AS ENUM ('FREE', 'STARTER', 'PRO', 'BUSINESS');
CREATE TYPE "TenantMemberRole" AS ENUM ('OWNER', 'ADMIN', 'TEACHER', 'STUDENT', 'ACCOUNTANT');
CREATE TYPE "TenantMemberStatus" AS ENUM ('INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED');

CREATE TABLE "tenants" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "type" "TenantType" NOT NULL,
  "status" "TenantStatus" NOT NULL DEFAULT 'ACTIVE',
  "billingStatus" "TenantBillingStatus" NOT NULL DEFAULT 'TRIAL',
  "plan" "TenantPlan" NOT NULL DEFAULT 'FREE',
  "ownerName" TEXT NOT NULL,
  "ownerEmail" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");
CREATE INDEX "tenants_type_status_idx" ON "tenants"("type", "status");
CREATE INDEX "tenants_ownerEmail_idx" ON "tenants"("ownerEmail");
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tenant_memberships" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT,
  "inviteEmail" TEXT NOT NULL,
  "role" "TenantMemberRole" NOT NULL,
  "status" "TenantMemberStatus" NOT NULL DEFAULT 'INVITED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenant_memberships_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tenant_memberships_tenantId_inviteEmail_key"
  ON "tenant_memberships"("tenantId", "inviteEmail");
CREATE UNIQUE INDEX "tenant_memberships_tenantId_userId_key"
  ON "tenant_memberships"("tenantId", "userId");
CREATE INDEX "tenant_memberships_userId_status_idx"
  ON "tenant_memberships"("userId", "status");
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "tenant_audit_events" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "changes" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_audit_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "tenant_audit_events_tenantId_createdAt_idx"
  ON "tenant_audit_events"("tenantId", "createdAt");
ALTER TABLE "tenant_audit_events" ADD CONSTRAINT "tenant_audit_events_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tenant_audit_events" ADD CONSTRAINT "tenant_audit_events_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
