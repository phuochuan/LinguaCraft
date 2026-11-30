import "server-only";

import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { TEACHING_LANGUAGE_CODES } from "@/lib/teaching-languages";

const languagesSchema = z.array(z.enum(TEACHING_LANGUAGE_CODES)).min(1).max(8).refine(
  (codes) => new Set(codes).size === codes.length,
  "Mỗi ngôn ngữ chỉ được chọn một lần",
);

export const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(63),
  type: z.enum(["PERSONAL", "ORGANIZATION"]),
  plan: z.enum(["FREE", "STARTER", "PRO", "BUSINESS"]),
  ownerName: z.string().trim().min(2).max(120),
  ownerEmail: z.email().trim().toLowerCase().max(254),
  teachingLanguages: languagesSchema,
});

export const updateTenantSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(120),
  type: z.enum(["PERSONAL", "ORGANIZATION"]),
  plan: z.enum(["FREE", "STARTER", "PRO", "BUSINESS"]),
  status: z.enum(["ACTIVE", "SUSPENDED", "ARCHIVED"]),
  billingStatus: z.enum(["TRIAL", "ACTIVE", "PAST_DUE", "RESTRICTED", "CANCELED"]),
  teachingLanguages: languagesSchema,
  reason: z.string().trim().min(8).max(500),
});

export async function listPlatformTenants(query: {
  search?: string;
  type?: string;
  status?: string;
}) {
  const search = (query.search ?? "").trim().slice(0, 100);
  const type = query.type === "PERSONAL" || query.type === "ORGANIZATION" ? query.type : undefined;
  const status = query.status === "ACTIVE" || query.status === "SUSPENDED" || query.status === "ARCHIVED"
    ? query.status : undefined;
  const where: Prisma.TenantWhereInput = {
    ...(type ? { type } : {}),
    ...(status ? { status } : {}),
    ...(search ? { OR: [
      { name: { contains: search, mode: "insensitive" as const } },
      { slug: { contains: search, mode: "insensitive" as const } },
      { ownerEmail: { contains: search, mode: "insensitive" as const } },
    ] } : {}),
  };
  const [tenants, total, personal, organization, attention] = await prisma.$transaction([
    prisma.tenant.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true, name: true, slug: true, type: true, status: true,
        billingStatus: true, plan: true, ownerName: true, ownerEmail: true,
        teachingLanguages: true,
        createdAt: true, updatedAt: true,
        memberships: { where: { role: "OWNER" }, select: { status: true, userId: true }, take: 1 },
      },
    }),
    prisma.tenant.count(),
    prisma.tenant.count({ where: { type: "PERSONAL" } }),
    prisma.tenant.count({ where: { type: "ORGANIZATION" } }),
    prisma.tenant.count({ where: { OR: [
      { status: { not: "ACTIVE" } },
      { billingStatus: { in: ["PAST_DUE", "RESTRICTED"] } },
    ] } }),
  ]);
  return { tenants, total, personal, organization, attention, truncated: tenants.length === 100 };
}

export async function createPlatformTenant(
  actorId: string,
  input: z.infer<typeof createTenantSchema>,
) {
  return prisma.$transaction(async (tx) => {
    const existingOwner = await tx.user.findUnique({
      where: { email: input.ownerEmail },
      select: { id: true, enabled: true },
    });
    const ownerUserId = existingOwner?.enabled ? existingOwner.id : null;
    const tenant = await tx.tenant.create({
      data: {
        ...input,
        createdById: actorId,
        memberships: {
          create: {
            inviteEmail: input.ownerEmail,
            userId: ownerUserId,
            role: "OWNER",
            status: "INVITED",
          },
        },
      },
    });
    await tx.tenantAuditEvent.create({
      data: {
        tenantId: tenant.id,
        actorId,
        action: "TENANT_CREATED",
        reason: "Platform Owner tạo centre",
        changes: {
          name: input.name, type: input.type, plan: input.plan,
          teachingLanguages: input.teachingLanguages,
          ownerEmail: input.ownerEmail,
          ownerStatus: "INVITED",
        },
      },
    });
    return tenant;
  });
}

export async function updatePlatformTenant(
  actorId: string,
  input: z.infer<typeof updateTenantSchema>,
) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.tenant.findUnique({ where: { id: input.id } });
    if (!current) return { error: "NOT_FOUND" as const };
    if (current.type === "ORGANIZATION" && input.type === "PERSONAL") {
      return { error: "TYPE_DOWNGRADE" as const };
    }

    const fields = ["name", "type", "plan", "status", "billingStatus"] as const;
    const changes: Record<string, { from: string; to: string }> = {};
    for (const field of fields) {
      if (current[field] !== input[field]) {
        changes[field] = { from: current[field], to: input[field] };
      }
    }
    if (JSON.stringify(current.teachingLanguages) !== JSON.stringify(input.teachingLanguages)) {
      changes.teachingLanguages = {
        from: current.teachingLanguages.join(", "),
        to: input.teachingLanguages.join(", "),
      };
    }
    if (Object.keys(changes).length === 0) return { error: "NO_CHANGE" as const };

    const updatedCount = await tx.tenant.updateMany({
      where: { id: input.id, updatedAt: current.updatedAt },
      data: {
        name: input.name,
        type: input.type,
        plan: input.plan,
        status: input.status,
        billingStatus: input.billingStatus,
        teachingLanguages: input.teachingLanguages,
      },
    });
    if (updatedCount.count !== 1) return { error: "CONFLICT" as const };

    await tx.tenantAuditEvent.create({
      data: {
        tenantId: input.id,
        actorId,
        action: "TENANT_UPDATED",
        reason: input.reason,
        changes,
      },
    });
    return { tenant: await tx.tenant.findUniqueOrThrow({ where: { id: input.id } }) };
  });
}
