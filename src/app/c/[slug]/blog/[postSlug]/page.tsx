import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { publicCanonical, publicSitePath, publicTenantBySlug } from "@/lib/tenant-public";

type Props = { params: Promise<{ slug: string; postSlug: string }> };

async function publishedPost(slug: string, postSlug: string) {
  const tenant = await publicTenantBySlug(slug);
  if (!tenant) return null;
  const post = await prisma.tenantBlogPost.findFirst({
    where: { tenantId: tenant.id, slug: postSlug, status: "PUBLISHED", publishedAt: { lte: new Date() } },
    select: { title: true, excerpt: true, body: true, publishedAt: true, updatedAt: true },
  });
  return post ? { tenant, post } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, postSlug } = await params;
  const result = await publishedPost(slug, postSlug);
  if (!result) return { title: "Bài viết không khả dụng", robots: { index: false, follow: false } };
  const url = publicCanonical(`${publicSitePath(slug)}/blog/${encodeURIComponent(postSlug)}`);
  return { title: `${result.post.title} | ${result.tenant.name}`, description: result.post.excerpt, alternates: { canonical: url }, openGraph: { title: result.post.title, description: result.post.excerpt, url, type: "article", publishedTime: result.post.publishedAt?.toISOString(), modifiedTime: result.post.updatedAt.toISOString() } };
}

export default async function PublicPost({ params }: Props) {
  const { slug, postSlug } = await params;
  const result = await publishedPost(slug, postSlug);
  if (!result) notFound();
  const { tenant, post } = result;
  return <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8"><Link href={`${publicSitePath(slug)}/blog`} className="text-sm font-bold text-primary hover:underline">← Bài viết của {tenant.name}</Link><article className="mt-8"><p className="text-xs font-bold uppercase tracking-widest text-primary">{tenant.name} · {post.publishedAt?.toLocaleDateString("vi-VN")}</p><h1 className="mt-3 text-4xl font-extrabold leading-tight tracking-tight">{post.title}</h1><p className="mt-5 text-lg leading-8 text-on-surface-variant">{post.excerpt}</p><div className="mt-8 border-t border-outline-variant/25 pt-8 text-base leading-8 text-on-surface"><p className="whitespace-pre-wrap break-words">{post.body}</p></div></article></main>;
}
