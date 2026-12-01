import Link from "next/link";
import { notFound } from "next/navigation";
import { publicSitePath, publicTenantBySlug } from "@/lib/tenant-public";

export default async function PublicCentreLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await publicTenantBySlug(slug);
  if (!tenant) notFound();
  const home = publicSitePath(slug);
  return <div className="min-h-screen bg-surface text-on-surface"><header className="border-b border-outline-variant/20 bg-surface-container-lowest"><nav aria-label="Điều hướng website trung tâm" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8"><Link href={home} className="text-lg font-extrabold tracking-tight"><span className="mr-2 inline-flex size-9 items-center justify-center rounded-xl bg-primary text-on-primary">L</span>{tenant.name}</Link><div className="flex gap-5 text-sm font-semibold"><Link href={home} className="hover:text-primary">Giới thiệu</Link><Link href={`${home}/blog`} className="hover:text-primary">Bài viết</Link></div></nav></header>{children}<footer className="mt-16 border-t border-outline-variant/20 px-5 py-7 text-sm text-on-surface-variant sm:px-8"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3"><span>© {new Date().getFullYear()} {tenant.name}</span><span>Website centre trên LinguaCraft</span></div></footer></div>;
}
