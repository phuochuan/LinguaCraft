import Link from "next/link";
import { notFound } from "next/navigation";
import { ownerTenantBySlug } from "@/lib/tenant-access";

export default async function CentreLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scope = await ownerTenantBySlug(slug);
  if (!scope) notFound();
  return <div className="min-h-screen bg-surface-container-low text-on-surface lg:flex">
    <aside className="bg-on-surface text-white lg:min-h-screen lg:w-64 lg:shrink-0">
      <div className="border-b border-white/10 px-5 py-6"><Link href="/" className="text-xl font-extrabold">LinguaCraft</Link><p className="mt-1 text-xs uppercase tracking-widest text-white/50">Không gian giảng dạy</p></div>
      <div className="p-3"><div className="rounded-xl border border-white/15 bg-white/5 p-3"><p className="text-xs text-white/55">Centre đang chọn</p><p className="mt-1 break-words font-bold">{scope.tenant.name}</p><p className="mt-1 text-xs text-white/60">{scope.tenant.type === "PERSONAL" ? "Personal Centre" : "Organization"}</p></div>
        <nav aria-label="Điều hướng centre" className="mt-4 flex gap-1 overflow-x-auto lg:flex-col"><Link href={`/centres/${slug}`} className="flex min-w-max items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-white/80 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><span aria-hidden="true" className="material-symbols-outlined text-xl">dashboard</span>Tổng quan</Link><Link href={`/centres/${slug}/courses`} className="flex min-w-max items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-white/80 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><span aria-hidden="true" className="material-symbols-outlined text-xl">menu_book</span>Khoá học</Link><Link href={`/centres/${slug}/website`} className="flex min-w-max items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-white/80 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><span aria-hidden="true" className="material-symbols-outlined text-xl">language</span>Website & blog</Link></nav>
      </div><div className="hidden border-t border-white/10 px-5 py-4 text-xs text-white/60 lg:block">{scope.user.name} · Owner</div>
    </aside>
    <div className="min-w-0 flex-1"><header className="border-b border-outline-variant/20 bg-surface-container-lowest px-5 py-4 sm:px-8"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · Workspace</p><p className="text-sm text-on-surface-variant">{scope.tenant.name}</p></div><Link href="/centres" className="rounded-xl border border-outline-variant/30 px-4 py-2.5 text-sm font-semibold hover:bg-surface-container">Đổi centre</Link></div></header>{children}</div>
  </div>;
}
