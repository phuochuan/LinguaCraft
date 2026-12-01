import "server-only";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import type { TenantMemberRole } from "@prisma/client";

export type TenantPermission =
  | "tenant.manage" | "members.manage" | "courses.manage"
  | "classes.manage" | "assignments.manage" | "assignments.submit"
  | "website.manage" | "tuition.manage" | "reports.financial"
  | "subscription.manage";

const ROLE_PERMISSIONS: Record<TenantMemberRole, readonly TenantPermission[]> = {
  OWNER: ["tenant.manage", "members.manage", "courses.manage", "classes.manage", "assignments.manage", "website.manage", "tuition.manage", "reports.financial", "subscription.manage"],
  ADMIN: ["members.manage", "courses.manage", "classes.manage", "assignments.manage", "website.manage", "tuition.manage", "reports.financial"],
  TEACHER: ["courses.manage", "classes.manage", "assignments.manage"],
  ACCOUNTANT: ["tuition.manage", "reports.financial"],
  STUDENT: ["assignments.submit"],
};

export function hasTenantPermission(role: TenantMemberRole, permission: TenantPermission) {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export async function authenticatedUser() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return prisma.user.findFirst({
    where: { id: session.user.id, enabled: true },
    select: { id: true, name: true, email: true },
  });
}

/** Resolve scope from the signed-in identity; never trust a tenantId supplied by the client. */
export async function tenantAccessBySlug(slug: string, permission?: TenantPermission, options?: { write?: boolean }) {
  const user = await authenticatedUser();
  if (!user) return null;
  const membership = await prisma.tenantMembership.findFirst({
    where: { userId: user.id, status: "ACTIVE", tenant: { slug } },
    select: {
      id: true, role: true,
      tenant: { select: { id: true, slug: true, name: true, type: true, status: true, billingStatus: true, plan: true, teachingLanguages: true } },
    },
  });
  if (!membership || membership.tenant.status !== "ACTIVE") return null;
  // A Personal Centre has one operator: its owner. Learners may join, but
  // legacy or manually inserted staff memberships must never gain access.
  if (membership.tenant.type === "PERSONAL" && !["OWNER", "STUDENT"].includes(membership.role)) return null;
  if (membership.tenant.type === "PERSONAL" && !["OWNER", "STUDENT"].includes(membership.role)) return null;
  if (permission && !hasTenantPermission(membership.role, permission)) return null;
  if (options?.write && ["RESTRICTED", "CANCELED"].includes(membership.tenant.billingStatus)) return null;
  return { user, membership, tenant: membership.tenant };
}

export async function ownerTenantBySlug(slug: string) {
  const user = await authenticatedUser();
  if (!user) return null;
  const tenant = await prisma.tenant.findFirst({
    where: {
      slug,
      memberships: { some: { userId: user.id, role: "OWNER", status: "ACTIVE" } },
    },
    select: {
      id: true, name: true, slug: true, type: true, plan: true,
      status: true, billingStatus: true, ownerName: true, createdAt: true,
      teachingLanguages: true,
      memberships: { select: { id: true, role: true, status: true } },
    },
  });
  return tenant ? { tenant, user } : null;
}
