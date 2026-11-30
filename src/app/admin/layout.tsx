"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { AdminThemeProvider, THEME_PALETTES } from "@/hooks/useAdminTheme";
import { UserActivityTracker } from "@/components/student-activity-tracker";
import { AIChatWidgetLoader } from "@/components/AIChatWidgetLoader";

const NAV = [
  { href: "/admin",                       icon: "dashboard",    label: "Tổng quan" },
  { href: "/admin/classes",               icon: "school",       label: "Lớp học" },
  { href: "/admin/accounts",              icon: "group",        label: "Tài khoản" },
  { href: "/admin/user-sessions",         icon: "monitor_heart", label: "Hoạt động user" },
  { href: "/admin/feedback",              icon: "lightbulb",    label: "Góp ý & ý tưởng" },
  { href: "/admin/content/courses",       icon: "menu_book",   label: "Khoá học" },
  { href: "/admin/content/vocabulary",   icon: "library_books", label: "Từ vựng" },
  { href: "/admin/assignments",          icon: "assignment",  label: "Bài tập" },
  { href: "/admin/questions",             icon: "quiz",         label: "Thư viện câu hỏi" },
  { href: "/admin/ai-questions",         icon: "auto_awesome", label: "✨ AI Câu hỏi" },
  { href: "/admin/exams",                icon: "fact_check",   label: "Luyện đề HSK" },
  { href: "/admin/notifications",         icon: "notifications_active", label: "Gửi thông báo" },
];

// Reads cached theme from sessionStorage → applies CSS vars before React hydrates
function ThemeInitScript() {
  const palettes = JSON.stringify(THEME_PALETTES);
  const keys = JSON.stringify(Object.keys(THEME_PALETTES));
  const code = `
(function() {
  try {
    var cached = sessionStorage.getItem('admin_theme');
    var valid = ${keys};
    if (cached && valid.indexOf(cached) !== -1) {
      var p = ${palettes}[cached];
      var r = document.documentElement;
      r.style.setProperty('--primary', p.primary);
      r.style.setProperty('--on-primary', p.onPrimary);
      r.style.setProperty('--primary-container', p.primaryContainer);
      r.style.setProperty('--on-primary-container', p.onPrimaryContainer);
      r.style.setProperty('--primary-fixed', p.primaryFixed);
      r.style.setProperty('--primary-fixed-dim', p.primaryFixedDim);
      r.style.setProperty('--on-primary-fixed', p.onPrimaryFixed);
      r.style.setProperty('--on-primary-fixed-variant', p.onPrimaryFixedVariant);
      r.style.setProperty('--inverse-primary', p.inversePrimary);
      r.style.setProperty('--surface-tint', p.surfaceTint);
    }
  } catch(e) {}
})();
  `.trim();
  return <Script id="theme-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: code }} />;
}

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();

  async function handleLogout() {
    try {
      const keys = Object.keys(sessionStorage);
      for (const key of keys) {
        if (key.startsWith("quiz_result_")) sessionStorage.removeItem(key);
      }
    } catch {}
    window.location.href = "/api/auth/logout";
  }

  const isActive = (href: string) =>
    href === "/admin" ? pathname === href : pathname.startsWith(href);

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/30 z-30 lg:hidden" onClick={onClose} />
      )}

      <aside className={`
        fixed top-0 left-0 h-full z-40 w-64
        bg-on-surface text-inverse-on-surface
        flex flex-col transition-transform duration-300
        lg:sticky lg:w-56 lg:translate-x-0 lg:z-auto lg:flex-shrink-0
        ${open ? "translate-x-0" : "-translate-x-full"}
      `}>
        {/* Logo */}
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <Link href="/admin" className="flex items-center gap-2.5">
            <Image src="/linguacraft-mark.svg" alt="LinguaCraft" width={32} height={32} className="object-contain" />
            <div>
              <p className="font-extrabold text-white leading-none">LinguaCraft</p>
              <p className="text-xs text-white/50 mt-0.5 uppercase tracking-wider">Hệ thống quản lý</p>
            </div>
          </Link>
          <button onClick={onClose} className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/10">
            <span className="material-symbols-outlined text-white/70" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} onClick={onClose}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all
                ${isActive(item.href)
                  ? "bg-white/15 text-white"
                  : "text-white/60 hover:bg-white/10 hover:text-white"}`}>
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </nav>

        {/* CTA */}
        <div className="mx-3 mb-3">
          <Link href="/admin/content/courses"
            className="flex items-center gap-2 w-full bg-primary text-on-primary px-4 py-3 rounded-xl text-sm font-bold hover:brightness-110 transition-all">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
            Tạo khóa học
          </Link>
        </div>

        {/* Footer */}
        <div className="border-t border-white/10 px-3 py-3 space-y-0.5">
          <Link href="/centres" onClick={onClose} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-white/75 hover:bg-white/10 hover:text-white"><span aria-hidden="true" className="material-symbols-outlined text-lg">corporate_fare</span>Centre của tôi</Link>
          <Link href="/admin/settings" onClick={onClose}
            className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-white/60 hover:bg-white/10 hover:text-white transition-all">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>settings</span>
            Cài đặt
          </Link>
          <button onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-white/60 hover:bg-white/10 hover:text-white transition-all">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>logout</span>
            Đăng xuất
          </button>
        </div>
      </aside>
    </>
  );
}

function Topbar({ onMenuClick }: { onMenuClick: () => void }) {
  return (
    <header className="h-14 border-b border-outline-variant/10 bg-surface-container-lowest flex items-center px-4 md:px-6 gap-3 sticky top-0 z-20">
      <button onClick={onMenuClick}
        className="lg:hidden w-9 h-9 flex items-center justify-center rounded-xl hover:bg-surface-container transition-colors flex-shrink-0">
        <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 22 }}>menu</span>
      </button>

      <div className="flex-1 max-w-sm">
        <div className="flex items-center gap-2 bg-surface-container px-3 py-2 rounded-xl">
          <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 18 }}>search</span>
          <input type="text" placeholder="Tìm kiếm nội dung..."
            className="bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant/60 outline-none flex-1 min-w-0 w-0" />
        </div>
      </div>

      <span className="hidden rounded-full bg-surface-container px-3 py-1 text-xs font-semibold text-on-surface-variant xl:inline">Học liệu tiếng Trung hiện có</span>

      <div className="ml-auto flex items-center gap-3">
        <Link href="/admin/assignments"
          className="hidden sm:flex items-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-xl text-sm font-bold hover:brightness-110 transition-all">
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>grading</span>
          Chấm bài
        </Link>

        <button className="relative w-9 h-9 rounded-xl hover:bg-surface-container flex items-center justify-center transition-colors">
          <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>notifications</span>
        </button>

        <Link href="/admin/settings"
          className="w-9 h-9 rounded-xl hover:bg-surface-container flex items-center justify-center transition-colors">
          <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>settings</span>
        </Link>

        <div className="flex items-center gap-2">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold text-on-surface leading-none">Giáo viên</p>
            <p className="text-xs text-on-surface-variant">Giảng viên cao cấp</p>
          </div>
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-on-primary text-xs font-bold">
            GV
          </div>
        </div>
      </div>
    </header>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <AdminThemeProvider>
      <ThemeInitScript />
      <UserActivityTracker />
      <div className="flex h-screen bg-surface-container-low overflow-hidden">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <Topbar onMenuClick={() => setSidebarOpen(true)} />
          <main className="flex-1 overflow-y-auto">
            {children}
          </main>
        </div>
      </div>
      <AIChatWidgetLoader />
    </AdminThemeProvider>
  );
}
