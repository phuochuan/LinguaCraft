"use client";

import { useCallback, useEffect, useState } from "react";

type FeedbackItem = {
  id: string;
  type: string;
  subject: string | null;
  content: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string; email: string };
};

type FeedbackPayload = {
  feedback: FeedbackItem[];
  stats: { total: number; new: number; ideas: number; bugs: number };
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
};

const TYPE_META: Record<string, { label: string; icon: string; className: string }> = {
  IDEA: { label: "Ý tưởng", icon: "lightbulb", className: "bg-amber-100 text-amber-800" },
  FEEDBACK: { label: "Góp ý", icon: "chat_bubble", className: "bg-blue-100 text-blue-800" },
  BUG: { label: "Báo lỗi", icon: "bug_report", className: "bg-red-100 text-red-800" },
};

const STATUS_META: Record<string, { label: string; className: string }> = {
  NEW: { label: "Mới", className: "bg-primary/10 text-primary" },
  REVIEWED: { label: "Đã xem", className: "bg-violet-100 text-violet-800" },
  RESOLVED: { label: "Đã xử lý", className: "bg-green-100 text-green-800" },
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));
}

function SkeletonRow() {
  return <div className="h-28 animate-pulse rounded-2xl bg-surface-container" />;
}

export default function AdminFeedbackPage() {
  const [data, setData] = useState<FeedbackPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<FeedbackItem | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [actionError, setActionError] = useState("");

  const loadFeedback = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    const query = new URLSearchParams({ page: String(page) });
    if (search.trim()) query.set("q", search.trim());
    if (type) query.set("type", type);
    if (status) query.set("status", status);

    try {
      const response = await fetch(`/api/admin/feedback?${query.toString()}`, {
        cache: "no-store",
        signal,
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Không thể tải dữ liệu góp ý");
      setData(payload);
    } catch (loadError) {
      if (loadError instanceof DOMException && loadError.name === "AbortError") return;
      setError(loadError instanceof Error ? loadError.message : "Không thể tải dữ liệu góp ý");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, search, status, type]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void loadFeedback(controller.signal), 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadFeedback]);

  async function acceptFeedback() {
    if (!selected || selected.status !== "NEW" || accepting) return;
    setAccepting(true);
    setActionError("");
    try {
      const response = await fetch("/api/admin/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedbackId: selected.id }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Không thể tiếp nhận góp ý");

      setSelected((current) => current ? { ...current, status: "REVIEWED", updatedAt: payload.feedback.updatedAt } : current);
      setData((current) => current ? {
        ...current,
        feedback: current.feedback.map((item) => item.id === selected.id
          ? { ...item, status: "REVIEWED", updatedAt: payload.feedback.updatedAt }
          : item),
        stats: { ...current.stats, new: Math.max(0, current.stats.new - 1) },
      } : current);
    } catch (acceptError) {
      setActionError(acceptError instanceof Error ? acceptError.message : "Không thể tiếp nhận góp ý");
    } finally {
      setAccepting(false);
    }
  }

  const stats = [
    { label: "Tổng góp ý", value: data?.stats.total ?? "—", icon: "forum", tone: "bg-primary/10 text-primary" },
    { label: "Chưa xem", value: data?.stats.new ?? "—", icon: "mark_email_unread", tone: "bg-blue-100 text-blue-700" },
    { label: "Ý tưởng", value: data?.stats.ideas ?? "—", icon: "lightbulb", tone: "bg-amber-100 text-amber-700" },
    { label: "Báo lỗi", value: data?.stats.bugs ?? "—", icon: "bug_report", tone: "bg-red-100 text-red-700" },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Lắng nghe học viên</p>
        <h1 className="mt-1 text-2xl font-extrabold text-on-surface md:text-3xl">Góp ý & ý tưởng</h1>
        <p className="mt-2 text-sm text-on-surface-variant">Theo dõi phản hồi học viên gửi trực tiếp từ ứng dụng.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((item) => (
          <div key={item.label} className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.tone}`}>
              <span className="material-symbols-outlined" style={{ fontSize: 21 }}>{item.icon}</span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-on-surface">{item.value}</p>
            <p className="text-xs font-semibold text-on-surface-variant">{item.label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 md:grid-cols-[1fr_180px_180px]">
        <label className="flex items-center gap-2 rounded-xl bg-surface-container px-3 py-2.5">
          <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 19 }}>search</span>
          <input
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            className="min-w-0 flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant/60"
            placeholder="Tìm nội dung, tên hoặc email..."
          />
        </label>
        <select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary">
          <option value="">Tất cả loại</option>
          <option value="IDEA">Ý tưởng</option>
          <option value="FEEDBACK">Góp ý</option>
          <option value="BUG">Báo lỗi</option>
        </select>
        <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary">
          <option value="">Tất cả trạng thái</option>
          <option value="NEW">Mới</option>
          <option value="REVIEWED">Đã xem</option>
          <option value="RESOLVED">Đã xử lý</option>
        </select>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-error/10 p-4 text-sm text-error">
          <span>{error}</span>
          <button onClick={() => void loadFeedback()} className="font-bold underline">Thử lại</button>
        </div>
      )}

      <div className="space-y-3">
        {loading && !data && [1, 2, 3].map((item) => <SkeletonRow key={item} />)}
        {!loading && data?.feedback.length === 0 && (
          <div className="rounded-3xl border border-dashed border-outline-variant/40 bg-surface-container-lowest px-6 py-14 text-center">
            <span className="material-symbols-outlined text-4xl text-on-surface-variant/50">inbox</span>
            <p className="mt-3 font-bold text-on-surface">Không tìm thấy góp ý phù hợp</p>
            <p className="mt-1 text-sm text-on-surface-variant">Thử thay đổi từ khóa hoặc bộ lọc.</p>
          </div>
        )}
        {data?.feedback.map((item) => {
          const typeMeta = TYPE_META[item.type] ?? TYPE_META.FEEDBACK;
          const statusMeta = STATUS_META[item.status] ?? STATUS_META.NEW;
          return (
            <button key={item.id} onClick={() => setSelected(item)} className="block w-full rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 text-left shadow-sm transition-all hover:border-primary/30 hover:shadow-md md:p-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-start">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${typeMeta.className}`}>
                  <span className="material-symbols-outlined" style={{ fontSize: 22 }}>{typeMeta.icon}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${typeMeta.className}`}>{typeMeta.label}</span>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusMeta.className}`}>{statusMeta.label}</span>
                    <span className="text-xs text-on-surface-variant">{formatDate(item.createdAt)}</span>
                  </div>
                  <h2 className="mt-2 truncate font-bold text-on-surface">{item.subject || "Không có tiêu đề"}</h2>
                  <p className="mt-1 line-clamp-2 text-sm leading-6 text-on-surface-variant">{item.content}</p>
                  <p className="mt-3 text-xs text-on-surface-variant"><span className="font-bold text-on-surface">{item.user.name}</span> · {item.user.email}</p>
                </div>
                <span className="material-symbols-outlined hidden text-on-surface-variant/50 md:block">chevron_right</span>
              </div>
            </button>
          );
        })}
      </div>

      {data && data.pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-outline-variant/20 bg-surface-container-lowest px-4 py-3">
          <p className="text-xs text-on-surface-variant">Trang {data.pagination.page}/{data.pagination.totalPages} · {data.pagination.total} kết quả</p>
          <div className="flex gap-2">
            <button disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-xl border border-outline-variant/30 px-3 py-2 text-sm font-bold text-on-surface disabled:opacity-40">Trước</button>
            <button disabled={page >= data.pagination.totalPages || loading} onClick={() => setPage((value) => value + 1)} className="rounded-xl bg-primary px-3 py-2 text-sm font-bold text-on-primary disabled:opacity-40">Sau</button>
          </div>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4" onClick={() => setSelected(null)}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-surface-container-lowest shadow-2xl sm:rounded-3xl" onClick={(event) => event.stopPropagation()}>
            <div className="sticky top-0 flex items-center justify-between border-b border-outline-variant/15 bg-surface-container-lowest px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-primary">Chi tiết phản hồi</p>
                <p className="mt-0.5 text-xs text-on-surface-variant">{formatDate(selected.createdAt)}</p>
              </div>
              <button onClick={() => setSelected(null)} className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-surface-container"><span className="material-symbols-outlined">close</span></button>
            </div>
            <div className="space-y-5 p-5 md:p-7">
              <div className="flex flex-wrap gap-2">
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${(TYPE_META[selected.type] ?? TYPE_META.FEEDBACK).className}`}>{(TYPE_META[selected.type] ?? TYPE_META.FEEDBACK).label}</span>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${(STATUS_META[selected.status] ?? STATUS_META.NEW).className}`}>{(STATUS_META[selected.status] ?? STATUS_META.NEW).label}</span>
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-on-surface">{selected.subject || "Không có tiêu đề"}</h2>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-on-surface">{selected.content}</p>
              </div>
              <div className="rounded-2xl bg-surface-container p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Người gửi</p>
                <p className="mt-2 font-bold text-on-surface">{selected.user.name}</p>
                <p className="text-sm text-on-surface-variant">{selected.user.email}</p>
              </div>
              {actionError && <p className="rounded-xl bg-error/10 px-4 py-3 text-sm font-semibold text-error">{actionError}</p>}
              {selected.status === "NEW" ? (
                <button
                  type="button"
                  onClick={() => void acceptFeedback()}
                  disabled={accepting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-bold text-on-primary transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>task_alt</span>
                  {accepting ? "Đang tiếp nhận..." : "Tiếp nhận & thông báo học viên"}
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-xl bg-green-100 px-4 py-3 text-sm font-bold text-green-800">
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>check_circle</span>
                  Đã tiếp nhận và gửi thông báo cho học viên
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
