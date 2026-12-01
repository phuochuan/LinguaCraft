import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { publicCanonical, publicSitePath, publicTenantBySlug } from "@/lib/tenant-public";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await publicTenantBySlug(slug);
  if (!tenant) return { title: "Blog không khả dụng", robots: { index: false, follow: false } };
  const url = publicCanonical(`${publicSitePath(slug)}/blog`);
  return { title: `Bài viết | ${tenant.name}`, description: `Tin tức và chia sẻ từ ${tenant.name}`, alternates: { canonical: url }, openGraph: { title: `Bài viết | ${tenant.name}`, url, type: "website" } };
}

export default async function PublicBlog({ params }: Props) {
  const { slug } = await params;
  const tenant = await publicTenantBySlug(slug);
  if (!tenant) notFound();
  const posts = await prisma.tenantBlogPost.findMany({
    where: { tenantId: tenant.id, status: "PUBLISHED", publishedAt: { lte: new Date() } },
    orderBy: { publishedAt: "desc" },
    select: { id: true, slug: true, title: true, excerpt: true, publishedAt: true },
  });
  const base = publicSitePath(slug);
  return <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8"><Link href={base} className="text-sm font-bold text-primary hover:underline">← {tenant.name}</Link><p className="mt-8 text-xs font-bold uppercase tracking-widest text-primary">Góc chia sẻ</p><h1 className="mt-2 text-4xl font-extrabold tracking-tight">Bài viết</h1><p className="mt-3 text-on-surface-variant">Thông tin và câu chuyện học tập từ {tenant.name}.</p>{posts.length === 0 ? <p className="mt-10 rounded-2xl bg-surface-container-low p-8 text-sm text-on-surface-variant">Centre chưa có bài viết công khai.</p> : <div className="mt-9 grid gap-4 md:grid-cols-2">{posts.map((post) => <article key={post.id} className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><p className="text-xs text-on-surface-variant">{post.publishedAt?.toLocaleDateString("vi-VN")}</p><h2 className="mt-3 text-xl font-bold"><Link href={`${base}/blog/${encodeURIComponent(post.slug)}`} className="hover:text-primary">{post.title}</Link></h2><p className="mt-3 text-sm leading-6 text-on-surface-variant">{post.excerpt}</p><Link href={`${base}/blog/${encodeURIComponent(post.slug)}`} className="mt-5 inline-flex min-h-11 items-center text-sm font-bold text-primary hover:underline">Đọc bài →</Link></article>)}</div>}</main>;
}
