import type { TenantMemberRole } from "@prisma/client";

export const TENANT_ROLE_NAMES: Record<TenantMemberRole, string> = {
  OWNER: "Admin centre",
  ADMIN: "Admin centre",
  TEACHER: "Giáo viên",
  STUDENT: "Học sinh",
};
