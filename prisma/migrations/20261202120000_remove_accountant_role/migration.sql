-- Never silently convert an existing member to a more privileged role.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "tenant_memberships" WHERE "role" = 'ACCOUNTANT') THEN
    RAISE EXCEPTION 'Cannot remove ACCOUNTANT while tenant memberships still use it; review and reassign those memberships first';
  END IF;
END $$;

ALTER TYPE "TenantMemberRole" RENAME TO "TenantMemberRole_old";
CREATE TYPE "TenantMemberRole" AS ENUM ('OWNER', 'ADMIN', 'TEACHER', 'STUDENT');
ALTER TABLE "tenant_memberships"
  ALTER COLUMN "role" TYPE "TenantMemberRole"
  USING ("role"::text::"TenantMemberRole");
DROP TYPE "TenantMemberRole_old";
