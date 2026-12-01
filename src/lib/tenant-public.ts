import "server-only";

import { prisma } from "@/lib/prisma";
import { absoluteAppUrl } from "@/lib/app-url";

export function publicSitePath(slug: string) {
  return `/c/${encodeURIComponent(slug)}`;
}

export function publicCanonical(path: string) {
  const origin = process.env.NEXT_PUBLIC_APP_ORIGIN || process.env.NEXTAUTH_URL || "http://localhost:3000";
  return absoluteAppUrl(path, origin);
}

export async function publicTenantBySlug(slug: string) {
  return prisma.tenant.findFirst({
    where: { slug, status: "ACTIVE", publicSite: { is: { publishedAt: { not: null } } } },
    select: {
      id: true, slug: true, name: true, type: true, teachingLanguages: true,
      publicSite: { select: { headline: true, intro: true, about: true, contactEmail: true, publishedAt: true, updatedAt: true } },
    },
  });
}
