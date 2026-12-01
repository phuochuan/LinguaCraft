import Link from "next/link";
import { notFound } from "next/navigation";
import { hasTenantPermission, tenantAccessBySlug } from "@/lib/tenant-access";

export default async function CentreLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug);
  if (!scope) notFound();
  const base = `/centres/${encodeURIComponent(slug)}`;
  const nav = [
    { href: base, icon: "dashboard", label: "Tổng quan", show: true },
    { href: `${base}/members`, icon: "groups", label: "Thành viên", show: hasTenantPermission(scope.membership.role, "members.manage") },
    { href: `${base}/courses`, icon: "menu_book", label: "Khóa học", show: hasTenantPermission(scope.membership.role, "courses.manage") },
    { href: `${base}/classes`, icon: "school", label: "Lớp học", show: scope.membership.role !== "ACCOUNTANT" },
    { href: `${base}/assignments`, icon: "assignment", label: "Bài tập", show: scope.membership.role !== "ACCOUNTANT" },
    { href: `${base}/learn`, icon: "auto_stories", label: "Học tập", show: scope.membership.role === "STUDENT" },
    { href: `${base}/website`, icon: "language", label: "Website & blog", show: hasTenantPermission(scope.membership.role, "website.manage") },
  ];
  return <div className="min-h-screen bg-surface-container-low text-on-surface lg:flex">
    <aside className="bg-on-surface text-white lg:min-h-screen lg:w-64 lg:shrink-0">
      <div className="border-b border-white/10 px-5 py-6"><Link href="/" className="text-xl font-extrabold">LinguaCraft</Link><p className="mt-1 text-xs uppercase tracking-widest text-white/50">Không gian giảng dạy</p></div>
      <div className="p-3"><div className="rounded-xl border border-white/15 bg-white/5 p-3"><p className="text-xs text-white/55">Centre đang chọn</p><p className="mt-1 break-words font-bold">{scope.tenant.name}</p><p className="mt-1 text-xs text-white/60">{scope.tenant.type === "PERSONAL" ? "Personal Centre" : "Organization"}</p></div>
        <nav aria-label="Điều hướng centre" className="mt-4 flex gap-1 overflow-x-auto lg:flex-col">{nav.filter((item) => item.show).map((item) => <Link key={item.href} href={item.href} className="flex min-w-max items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-white/80 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><span aria-hidden="true" className="material-symbols-outlined text-xl">{item.icon}</span>{item.label}</Link>)}</nav>
      </div><div className="hidden border-t border-white/10 px-5 py-4 text-xs text-white/60 lg:block">{scope.user.name} · {scope.membership.role}</div>
    </aside>
    <div className="min-w-0 flex-1"><header className="border-b border-outline-variant/20 bg-surface-container-lowest px-5 py-4 sm:px-8"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · Workspace</p><p className="text-sm text-on-surface-variant">{scope.tenant.name}</p></div><Link href="/centres" className="rounded-xl border border-outline-variant/30 px-4 py-2.5 text-sm font-semibold hover:bg-surface-container">Đổi centre</Link></div></header>{children}</div>
  </div>;
}
