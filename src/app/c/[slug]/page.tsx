import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { teachingLanguageNames } from "@/lib/teaching-languages";
import { publicCanonical, publicSitePath, publicTenantBySlug } from "@/lib/tenant-public";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await publicTenantBySlug(slug);
  if (!tenant?.publicSite) return { title: "Centre không khả dụng", robots: { index: false, follow: false } };
  const url = publicCanonical(publicSitePath(slug));
  return {
    title: `${tenant.name} | LinguaCraft`, description: tenant.publicSite.intro.slice(0, 160),
    alternates: { canonical: url }, openGraph: { title: tenant.publicSite.headline, description: tenant.publicSite.intro.slice(0, 160), url, type: "website" },
  };
}

export default async function PublicCentreHome({ params }: Props) {
  const { slug } = await params;
  const tenant = await publicTenantBySlug(slug);
  if (!tenant?.publicSite) notFound();
  const posts = await prisma.tenantBlogPost.findMany({
    where: { tenantId: tenant.id, status: "PUBLISHED", publishedAt: { lte: new Date() } },
    orderBy: { publishedAt: "desc" }, take: 3,
    select: { id: true, slug: true, title: true, excerpt: true, publishedAt: true },
  });
  const base = publicSitePath(slug);
  return <main>
    <section className="bg-on-surface px-5 py-20 text-white sm:px-8 lg:py-28"><div className="mx-auto max-w-6xl"><p className="text-xs font-bold uppercase tracking-widest text-white/60">{tenant.type === "PERSONAL" ? "Giáo viên độc lập" : "Trung tâm ngoại ngữ"}</p><h1 className="mt-5 max-w-4xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">{tenant.publicSite.headline}</h1><p className="mt-6 max-w-2xl whitespace-pre-wrap text-lg leading-8 text-white/75">{tenant.publicSite.intro}</p>{tenant.publicSite.contactEmail && <a href={`mailto:${tenant.publicSite.contactEmail}`} className="mt-8 inline-flex min-h-12 items-center rounded-xl bg-white px-6 text-sm font-bold text-on-surface hover:bg-surface-container">Liên hệ centre</a>}</div></section>
    <section className="mx-auto grid max-w-6xl gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_.65fr]"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Về chúng tôi</p><h2 className="mt-3 text-3xl font-extrabold">Học ngôn ngữ cùng {tenant.name}</h2><p className="mt-5 whitespace-pre-wrap leading-7 text-on-surface-variant">{tenant.publicSite.about || tenant.publicSite.intro}</p></div><div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><h2 className="text-lg font-bold">Ngôn ngữ giảng dạy</h2><ul className="mt-4 flex flex-wrap gap-2">{teachingLanguageNames(tenant.teachingLanguages).map((language) => <li key={language} className="rounded-full bg-primary-container px-4 py-2 text-sm font-semibold text-on-primary-container">{language}</li>)}</ul>{tenant.teachingLanguages.length === 0 && <p className="mt-3 text-sm text-on-surface-variant">Centre đang cập nhật thông tin ngôn ngữ.</p>}</div></section>
    {posts.length > 0 && <section className="bg-surface-container-low px-5 py-16 sm:px-8"><div className="mx-auto max-w-6xl"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Góc chia sẻ</p><h2 className="mt-2 text-3xl font-extrabold">Bài viết mới</h2></div><Link href={`${base}/blog`} className="text-sm font-bold text-primary hover:underline">Xem tất cả →</Link></div><div className="mt-7 grid gap-4 md:grid-cols-3">{posts.map((post) => <article key={post.id} className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><p className="text-xs text-on-surface-variant">{post.publishedAt?.toLocaleDateString("vi-VN")}</p><h3 className="mt-3 text-lg font-bold"><Link href={`${base}/blog/${encodeURIComponent(post.slug)}`} className="hover:text-primary">{post.title}</Link></h3><p className="mt-3 text-sm leading-6 text-on-surface-variant">{post.excerpt}</p></article>)}</div></div></section>}
  </main>;
}
