"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useDashboard, type DashboardData } from "@/hooks/useDashboard";
import { useDarkMode, ColorMode } from "@/hooks/useDarkMode";
import { UserActivityTracker } from "@/components/student-activity-tracker";
import { AIChatWidgetLoader } from "@/components/AIChatWidgetLoader";
import {
  initializeFirebaseAnalytics,
  listenForForegroundMessages,
  subscribeToPushNotifications,
} from "@/lib/firebase-client";

// ─── Nav config ───────────────────────────────────────────────────────────────
const NAV = [
  { href: "/home/student",             icon: "dashboard",         label: "Bảng điều khiển" },
  { href: "/home/student/schedule", icon: "calendar_month", label: "Lịch học" },
  { href: "/home/student/flashcard",    icon: "record_voice_over", label: "Flashcard"       },
  { href: "/home/student/assignments", icon: "favorite",           label: "Bài tập"         },
  { href: "/home/student/quiz",   icon: "circle",             label: "Quiz"       },
  { href: "/home/student/mock-exam", icon: "fact_check", label: "Luyện đề" },
  { href: "/home/student/hanzi-writing", icon: "draw", label: "Luyện chữ" },
];

type NotificationItem = DashboardData["notifications"][number];

// ─── Sidebar ──────────────────────────────────────────────────────────────────
function Sidebar({ open, onClose, onFeedbackOpen }: {
  open: boolean;
  onClose: () => void;
  onFeedbackOpen: () => void;
}) {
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

  // Active nếu pathname bắt đầu bằng href để các route con vẫn highlight đúng mục.
  const isActive = (href: string) =>
    href === "/home/student"
      ? pathname === href
      : pathname.startsWith(href);

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/30 z-30 lg:hidden" onClick={onClose} />
      )}

      <aside className={`
        fixed top-0 left-0 h-full z-40 w-64
        bg-surface-container-lowest border-r border-outline-variant/20
        flex flex-col transition-transform duration-300
        lg:sticky lg:w-56 lg:translate-x-0 lg:z-auto lg:flex-shrink-0
        ${open ? "translate-x-0" : "-translate-x-full"}
      `}>
        {/* Logo */}
        <div className="px-5 py-5 border-b border-outline-variant/10 flex items-center justify-between">
          <Link href="/home/student" className="flex items-center gap-2.5">
            <Image src="/linguacraft-mark.svg" alt="LinguaCraft" width={36} height={36} className="object-contain" />
            <div>
              <p className="font-extrabold text-sm text-on-surface leading-none">LinguaCraft</p>
              <p className="text-xs text-on-surface-variant mt-0.5">Không gian học tập</p>
            </div>
          </Link>
          <button onClick={onClose}
            className="lg:hidden w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-container">
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>

        {/* Nav links */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} onClick={onClose}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all
                ${isActive(item.href)
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"}`}>
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>{item.icon}</span>
              {item.label}
            </Link>
          ))}

          {/* <Link href="/home/student/vocabulary" onClick={onClose}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all
              ${isActive("/home/student/vocabulary")
                ? "bg-primary text-on-primary"
                : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"}`}>
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>library_books</span>
            Kho từ vựng
          </Link> */}
        </nav>

          <Link href="/centres" onClick={onClose} className="mx-3 mb-3 flex items-center gap-3 rounded-xl border border-outline-variant/20 px-3 py-2.5 text-sm font-semibold text-on-surface-variant hover:bg-surface-container"><span aria-hidden="true" className="material-symbols-outlined text-xl">corporate_fare</span>Centre của tôi</Link>

        {/* Premium upsell */}
        {/* <div className="mx-3 mb-3 p-4 bg-primary-container rounded-2xl">
          <p className="text-xs font-bold text-on-primary-container mb-1">Sẵn sàng bứt phá?</p>
          <button className="w-full bg-primary text-on-primary text-xs font-bold py-2 rounded-lg hover:brightness-110 transition-all mt-1">
            Nâng cấp Premium
          </button>
        </div> */}

        {/* Footer */}
        <div className="border-t border-outline-variant/10 px-3 py-3 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onFeedbackOpen();
            }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-on-surface-variant hover:bg-surface-container transition-all"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>lightbulb</span>
            Góp ý & ý tưởng
          </button>
          <Link href="/home/student/settings" onClick={onClose}
            className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-on-surface-variant hover:bg-surface-container transition-all">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>settings</span>
            Cài đặt
          </Link>
          <button onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-on-surface-variant hover:bg-surface-container transition-all">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>logout</span>
            Đăng xuất
          </button>
        </div>
      </aside>
    </>
  );
}

function FeedbackModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [type, setType] = useState<"IDEA" | "FEEDBACK" | "BUG">("IDEA");
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, submitting]);

  function closeAndReset() {
    if (submitting) return;
    setType("IDEA");
    setSubject("");
    setContent("");
    setError("");
    setSent(false);
    onClose();
  }

  async function submitFeedback(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/student/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, subject, content }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Chúng mình chưa thể gửi góp ý. Bạn thử lại nhé!");
      setSent(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Chúng mình chưa thể gửi góp ý. Bạn thử lại nhé!");
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) return null;

  const typeOptions = [
    { value: "IDEA" as const, icon: "lightbulb", label: "Ý tưởng" },
    { value: "FEEDBACK" as const, icon: "chat", label: "Góp ý" },
    { value: "BUG" as const, icon: "bug_report", label: "Báo lỗi" },
  ];

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="feedback-title">
      <button type="button" aria-label="Đóng" onClick={closeAndReset} className="absolute inset-0 bg-black/45 backdrop-blur-[1px]" />
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-outline-variant/20 bg-surface-container-lowest shadow-2xl">
        <div className="flex items-start gap-3 border-b border-outline-variant/10 px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-fixed text-primary">
            <span className="material-symbols-outlined">emoji_objects</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="feedback-title" className="font-bold text-on-surface">Góp ý & ý tưởng</h2>
            <p className="mt-0.5 text-xs text-on-surface-variant">Chia sẻ với chúng mình điều bạn muốn LinguaCraft cải thiện hoặc phát triển thêm nhé.</p>
          </div>
          <button type="button" aria-label="Đóng" onClick={closeAndReset} disabled={submitting}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container disabled:opacity-50">
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>

        {sent ? (
          <div className="px-6 py-10 text-center">
            <span className="material-symbols-outlined mb-3 block text-secondary" style={{ fontSize: 48, fontVariationSettings: "'FILL' 1" }}>check_circle</span>
            <p className="font-bold text-on-surface">Cảm ơn bạn đã chia sẻ với chúng mình nha!</p>
            <p className="mt-1 text-sm text-on-surface-variant">Ý kiến của bạn đã được ghi nhận rồi ạ.</p>
            <button type="button" onClick={closeAndReset} className="mt-5 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary hover:brightness-110">
              Hoàn tất
            </button>
          </div>
        ) : (
          <form onSubmit={submitFeedback} className="space-y-4 px-5 py-5">
            <div>
              <p className="mb-2 text-xs font-bold text-on-surface">Bạn muốn gửi gì cho chúng mình?</p>
              <div className="grid grid-cols-3 gap-2">
                {typeOptions.map((option) => (
                  <button key={option.value} type="button" onClick={() => setType(option.value)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-bold transition-colors ${
                      type === option.value
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-outline-variant/30 text-on-surface-variant hover:bg-surface-container"
                    }`}>
                    <span className="material-symbols-outlined" style={{ fontSize: 17 }}>{option.icon}</span>
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-on-surface">Tiêu đề <span className="font-normal text-on-surface-variant">(không bắt buộc)</span></span>
              <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={120}
                placeholder="Tóm tắt ý kiến của bạn"
                className="w-full rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-on-surface">Nội dung</span>
              <textarea value={content} onChange={(event) => setContent(event.target.value)} minLength={10} maxLength={3000} required rows={6}
                placeholder="Mô tả chi tiết góp ý, ý tưởng hoặc lỗi bạn gặp phải..."
                className="w-full resize-none rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary" />
              <span className="mt-1 block text-right text-[11px] text-on-surface-variant">{content.length}/3000</span>
            </label>
            {error && <p className="text-xs font-semibold text-error">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-outline-variant/10 pt-4">
              <button type="button" onClick={closeAndReset} disabled={submitting}
                className="rounded-xl bg-surface-container px-4 py-2.5 text-sm font-bold text-on-surface disabled:opacity-50">Hủy</button>
              <button type="submit" disabled={submitting || content.trim().length < 10}
                className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
                {submitting ? "Đang gửi..." : "Gửi góp ý"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// ─── Bottom nav (mobile) ──────────────────────────────────────────────────────
function BottomNav() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/home/student"
      ? pathname === href
      : pathname.startsWith(href);

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface-container-lowest border-t border-outline-variant/20 flex">
      {NAV.map((item) => {
        const active     = isActive(item.href);
        const isPractice = item.href === "/home/student/practice";
        return (
          <Link key={item.href} href={item.href}
            className={`flex-1 flex flex-col items-center justify-center py-2 gap-0.5 transition-colors
              ${active ? "text-primary" : "text-on-surface-variant"}`}>
            {isPractice ? (
              <div className="w-12 h-12 rounded-2xl bg-primary flex items-center justify-center -mt-5 shadow-lg">
                <span className="material-symbols-outlined text-on-primary" style={{ fontSize: 22 }}>
                  {item.icon}
                </span>
              </div>
            ) : (
              <span className="material-symbols-outlined" style={{
                fontSize: 22,
                fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0",
              }}>
                {item.icon}
              </span>
            )}
            <span className={`text-[10px] font-semibold leading-none ${isPractice ? "mt-1" : ""}`}>
              {item.label.split(" ").pop()}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

// ─── Topbar ───────────────────────────────────────────────────────────────────
function Topbar({ onMenuClick }: { onMenuClick: () => void }) {
  const { data, markNotificationRead, refetch } = useDashboard();
  const [showNotif, setShowNotif] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<NotificationItem | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pushState, setPushState] = useState<"idle" | "loading" | "enabled">("idle");
  const [pushError, setPushError] = useState("");
  const [pushMessage, setPushMessage] = useState<{ title: string; body: string } | null>(null);
  const unread = data?.notifications?.length ?? 0;
  const { isDark, mode, setMode } = useDarkMode();

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleNotificationsChanged = () => refetch();
    window.addEventListener("linguacraft:notifications-changed", handleNotificationsChanged);
    return () => window.removeEventListener("linguacraft:notifications-changed", handleNotificationsChanged);
  }, [refetch]);

  useEffect(() => {
    void initializeFirebaseAnalytics();
    let unsubscribe = () => undefined;
    void listenForForegroundMessages((message) => {
      setPushMessage(message);
      window.setTimeout(() => setPushMessage(null), 5000);
    }).then((cleanup) => { unsubscribe = cleanup; });
    return () => unsubscribe();
  }, []);

  async function enablePushNotifications() {
    setPushState("loading");
    setPushError("");
    try {
      await subscribeToPushNotifications();
      setPushState("enabled");
    } catch (enableError) {
      setPushState("idle");
      setPushError(enableError instanceof Error ? enableError.message : "Không thể bật thông báo web.");
    }
  }

  useEffect(() => {
    if (!selectedNotification) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedNotification(null);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedNotification]);

  function cycleMode() {
    const order: ColorMode[] = ['light', 'dark', 'system'];
    const idx = order.indexOf(mode);
    setMode(order[(idx + 1) % order.length]);
  }

  function timeAgo(iso: string) {
    const diff = nowMs - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 60)  return `${m} phút trước`;
    const h = Math.floor(m / 60);
    if (h < 24)  return `${h} giờ trước`;
    return `${Math.floor(h / 24)} ngày trước`;
  }

  function notificationIcon(type: string) {
    if (type === "graded" || type === "GRADE") return "grade";
    if (type === "badge" || type === "BADGE") return "military_tech";
    if (type === "SYSTEM") return "campaign";
    return "assignment";
  }

  return (
    <>
      <header className="h-14 border-b border-outline-variant/10 bg-surface-container-lowest flex items-center px-4 md:px-6 gap-3 sticky top-0 z-20">
      <button onClick={onMenuClick}
        className="lg:hidden w-9 h-9 flex items-center justify-center rounded-xl hover:bg-surface-container transition-colors flex-shrink-0">
        <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 22 }}>menu</span>
      </button>

      <div className="flex items-center gap-2 ml-auto">
        {/* Dark mode toggle */}
        <button
          onClick={cycleMode}
          title={mode === 'light' ? 'Chế độ tối' : mode === 'dark' ? 'Chế độ sáng' : 'Theo hệ thống'}
          className="w-9 h-9 rounded-xl hover:bg-surface-container flex items-center justify-center transition-colors"
        >
          <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>
            {isDark ? 'light_mode' : 'dark_mode'}
          </span>
        </button>

        {/* Streak */}
        <div className="flex items-center gap-1 bg-surface-container px-2.5 py-1.5 rounded-xl">
          <span className="material-symbols-outlined text-tertiary"
            style={{ fontSize: 16, fontVariationSettings: "'FILL' 1" }}>local_fire_department</span>
          <span className="text-sm font-bold text-on-surface">{data?.user.streakDays ?? "—"}</span>
        </div>

        {/* XP */}
        <div className="hidden sm:flex items-center gap-1 bg-surface-container px-2.5 py-1.5 rounded-xl">
          <span className="material-symbols-outlined text-secondary"
            style={{ fontSize: 16, fontVariationSettings: "'FILL' 1" }}>military_tech</span>
          <span className="text-sm font-bold text-on-surface">
            {data ? data.user.xp.toLocaleString("vi-VN") : "—"}
          </span>
        </div>

        {/* Notifications */}
        <div className="relative">
          <button onClick={() => setShowNotif(!showNotif)}
            className="relative w-9 h-9 rounded-xl hover:bg-surface-container flex items-center justify-center transition-colors">
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>notifications</span>
            {unread > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 bg-error rounded-full text-white text-[10px] font-bold flex items-center justify-center">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>

          {showNotif && (
            <div className="absolute right-0 top-11 w-72 md:w-80 bg-surface-container-lowest rounded-2xl shadow-xl border border-outline-variant/20 overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-outline-variant/10">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">Thông báo</span>
                  <span className="text-xs text-on-surface-variant">{unread} chưa đọc</span>
                </div>
                <button
                  type="button"
                  disabled={pushState !== "idle"}
                  onClick={() => void enablePushNotifications()}
                  className="mt-2 w-full rounded-lg bg-primary-container px-3 py-2 text-xs font-bold text-on-primary-container disabled:opacity-60"
                >
                  {pushState === "loading" ? "Đang bật..." : pushState === "enabled" ? "Đã bật thông báo trên thiết bị" : "Bật thông báo trên thiết bị"}
                </button>
                {pushError && <p className="mt-1 text-xs text-error">{pushError}</p>}
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-outline-variant/10">
                {!data?.notifications.length && (
                  <p className="text-sm text-on-surface-variant p-4 text-center">Bạn chưa có thông báo mới nha.</p>
                )}
                {data?.notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setSelectedNotification(n);
                      setShowNotif(false);
                      void markNotificationRead(n.id).catch(() => undefined);
                    }}
                    className="w-full flex gap-3 px-4 py-3 text-left hover:bg-surface-container transition-colors"
                  >
                    <div className="w-8 h-8 rounded-full bg-primary-fixed flex items-center justify-center flex-shrink-0">
                      <span className="material-symbols-outlined text-primary text-sm">
                        {notificationIcon(n.type)}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-on-surface truncate">{n.title}</p>
                      <p className="text-xs text-on-surface-variant truncate">{n.body}</p>
                      <p className="text-xs text-on-surface-variant/60 mt-0.5">{timeAgo(n.createdAt)}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Avatar */}
        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-on-primary text-xs font-bold overflow-hidden flex-shrink-0">
          {data?.user.image
            ? <img src={data.user.image} alt="" className="w-full h-full object-cover" />
            : (data?.user.name?.slice(0, 2).toUpperCase() ?? "FC")
          }
        </div>
      </div>
      </header>

      {selectedNotification && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notification-detail-title"
        >
          <button
            type="button"
            aria-label="Đóng chi tiết thông báo"
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
            onClick={() => setSelectedNotification(null)}
          />

          <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-outline-variant/20 bg-surface-container-lowest shadow-2xl">
            <div className="flex items-start gap-3 border-b border-outline-variant/10 px-5 py-4">
              <div className="mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary-fixed">
                <span className="material-symbols-outlined text-primary">
                  {notificationIcon(selectedNotification.type)}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="notification-detail-title" className="text-base font-bold text-on-surface">
                  {selectedNotification.title}
                </h2>
                <p className="mt-1 text-xs text-on-surface-variant">
                  {new Date(selectedNotification.createdAt).toLocaleString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  })}
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setSelectedNotification(null)}
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>close</span>
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto px-5 py-5">
              <p className="whitespace-pre-wrap break-words text-sm leading-6 text-on-surface">
                {selectedNotification.body}
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-outline-variant/10 px-5 py-4">
              <button
                type="button"
                onClick={() => setSelectedNotification(null)}
                className="rounded-xl bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
              >
                Đóng
              </button>
              {selectedNotification.link && (
                <Link
                  href={selectedNotification.link}
                  onClick={() => setSelectedNotification(null)}
                  className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-all hover:brightness-110"
                >
                  Xem nội dung liên quan
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
      {pushMessage && (
        <div className="fixed right-4 top-16 z-[110] w-80 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-xl">
          <p className="text-sm font-bold text-on-surface">{pushMessage.title}</p>
          <p className="mt-1 text-xs text-on-surface-variant">{pushMessage.body}</p>
        </div>
      )}
    </>
  );
}

// ─── Routes that get full-screen treatment (no sidebar/topbar) ────────────────
function isFocusRoute(pathname: string) {
  // Flashcard study sessions, quiz sessions, quiz reviews — full immersive UI
  return (
    pathname.includes('/flashcard/') ||
    pathname.includes('/quiz/') ||
    pathname.includes('/lessons/') ||
    pathname.includes('/ai-quiz/')
  );
}

// ─── Layout ───────────────────────────────────────────────────────────────────
export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const pathname = usePathname();
  const focusMode = isFocusRoute(pathname);

  return (
    <div className="flex h-screen bg-surface-container-low overflow-hidden">
      <UserActivityTracker />
      {!focusMode && (
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onFeedbackOpen={() => setFeedbackOpen(true)}
        />
      )}

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {!focusMode && <Topbar onMenuClick={() => setSidebarOpen(true)} />}

        {/* Focus routes use their own full-viewport header; otherwise pb-20 for mobile bottom nav */}
        <main className={`flex-1 overflow-y-auto ${focusMode ? '' : 'pb-20 lg:pb-0'}`}>
          {children}
        </main>
      </div>

      {/* <BottomNav /> */}
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <AIChatWidgetLoader />
    </div>
  );
}
