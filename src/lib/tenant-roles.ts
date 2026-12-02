import type { TenantMemberRole } from "@prisma/client";

export const TENANT_ROLE_NAMES: Record<TenantMemberRole, string> = {
  OWNER: "Chủ centre",
  ADMIN: "Quản trị",
  TEACHER: "Giáo viên",
  STUDENT: "Học viên",
  ACCOUNTANT: "Kế toán",
};
