import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { publicCanonical, publicSitePath } from "@/lib/tenant-public";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const tenants = await prisma.tenant.findMany({
    where: { status: "ACTIVE", publicSite: { is: { publishedAt: { not: null } } } },
    select: {
      id: true, slug: true,
      publicSite: { select: { updatedAt: true } },
      blogPosts: { where: { status: "PUBLISHED", publishedAt: { lte: new Date() } }, select: { slug: true, updatedAt: true } },
    },
  });
  return [
    { url: publicCanonical("/"), changeFrequency: "monthly", priority: 1 },
    ...tenants.flatMap((tenant) => {
      const base = publicSitePath(tenant.slug);
      return [
        { url: publicCanonical(base), lastModified: tenant.publicSite?.updatedAt, changeFrequency: "weekly" as const, priority: 0.8 },
        { url: publicCanonical(`${base}/blog`), lastModified: tenant.publicSite?.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 },
        ...tenant.blogPosts.map((post) => ({ url: publicCanonical(`${base}/blog/${encodeURIComponent(post.slug)}`), lastModified: post.updatedAt, changeFrequency: "monthly" as const, priority: 0.5 })),
      ];
    }),
  ];
}
