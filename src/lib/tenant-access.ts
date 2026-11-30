import "server-only";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function authenticatedUser() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return prisma.user.findFirst({
    where: { id: session.user.id, enabled: true },
    select: { id: true, name: true, email: true },
  });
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
