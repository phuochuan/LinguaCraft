import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { requirePlatformOwner } from "@/lib/platform-owner";

const nav = [
  { href: "/platform", icon: "dashboard", label: "Tổng quan nền tảng" },
  { href: "/platform/centres", icon: "corporate_fare", label: "Tất cả centre" },
  { href: "/platform/audit", icon: "history", label: "Nhật ký nền tảng" },
];

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=%2Fplatform");
  const owner = await requirePlatformOwner();
  if (!owner) notFound();

  return (
    <div className="min-h-screen bg-surface-container-low text-on-surface lg:flex">
      <aside className="bg-on-surface text-white lg:w-64 lg:min-h-screen lg:flex-shrink-0">
        <div className="px-5 py-6 border-b border-white/10">
          <Link href="/platform" className="text-xl font-extrabold tracking-tight">LinguaCraft</Link>
          <p className="mt-1 text-xs uppercase tracking-widest text-white/50">Quản trị nền tảng</p>
        </div>
        <div className="px-3 py-4">
          <p className="rounded-xl border border-amber-300/20 bg-amber-100/10 px-3 py-3 text-xs leading-5 text-amber-100">
            Không gian riêng của Platform Owner. Các centre được quản lý độc lập.
          </p>
          <nav aria-label="Quản trị nền tảng" className="mt-5 flex gap-1 overflow-x-auto lg:flex-col">
            {nav.map((item) => (
              <Link key={item.href} href={item.href}
                className="flex min-w-max items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-white/75 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                <span aria-hidden="true" className="material-symbols-outlined text-xl">{item.icon}</span>
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="hidden border-t border-white/10 px-5 py-4 text-xs text-white/55 lg:block">
          {owner.name} · {owner.email}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="border-b border-outline-variant/20 bg-surface-container-lowest px-5 py-4 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-primary">Platform Admin</p>
              <p className="text-sm text-on-surface-variant">Quản lý Organization và Personal Centre</p>
            </div>
            <Link href="/admin" className="rounded-xl border border-outline-variant/30 px-4 py-2.5 text-sm font-semibold hover:bg-surface-container">
              Về khu quản lý học tập
            </Link>
          </div>
        </header>
        <main id="content" className="mx-auto max-w-7xl px-5 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
