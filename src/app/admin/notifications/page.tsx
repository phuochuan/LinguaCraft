"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

type Recipient = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  pushDevices: number;
};

export default function AdminNotificationsPage() {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Recipient[]>([]);
  const [selected, setSelected] = useState<Recipient[]>([]);
  const [searching, setSearching] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const selectedIds = useMemo(() => new Set(selected.map((user) => user.id)), [selected]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch(`/api/admin/notifications?q=${encodeURIComponent(search.trim())}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Không thể tìm học viên");
        setResults(payload.users ?? []);
      } catch (searchError) {
        if (!(searchError instanceof DOMException && searchError.name === "AbortError")) {
          setError(searchError instanceof Error ? searchError.message : "Không thể tìm học viên");
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [search]);

  function toggleRecipient(user: Recipient) {
    setSelected((current) => current.some(({ id }) => id === user.id)
      ? current.filter(({ id }) => id !== user.id)
      : [...current, user]);
  }

  async function sendNotification(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientIds: selected.map(({ id }) => id), title, body, link }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "Không thể gửi thông báo");
      setSuccess(`Đã gửi cho ${payload.recipients} học viên · ${payload.pushSent} thiết bị nhận push.`);
      setTitle("");
      setBody("");
      setLink("");
      setSelected([]);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Không thể gửi thông báo");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Firebase notification</p>
        <h1 className="mt-1 text-2xl font-extrabold text-on-surface md:text-3xl">Gửi thông báo</h1>
        <p className="mt-2 text-sm text-on-surface-variant">Thông báo luôn xuất hiện trong ứng dụng; thiết bị đã đăng ký sẽ nhận thêm web push.</p>
      </div>

      <form onSubmit={sendNotification} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)]">
        <section className="rounded-3xl border border-outline-variant/20 bg-surface-container-lowest p-5 shadow-sm">
          <h2 className="font-bold text-on-surface">1. Chọn người nhận</h2>
          <label className="mt-4 flex items-center gap-2 rounded-xl bg-surface-container px-3 py-2.5">
            <span className="material-symbols-outlined text-on-surface-variant">search</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên hoặc email..." className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>

          {selected.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {selected.map((user) => (
                <button key={user.id} type="button" onClick={() => toggleRecipient(user)} className="rounded-full bg-primary-container px-3 py-1.5 text-xs font-bold text-on-primary-container">
                  {user.name} ×
                </button>
              ))}
            </div>
          )}

          <div className="mt-4 max-h-[430px] space-y-2 overflow-y-auto">
            {searching && <p className="p-4 text-center text-sm text-on-surface-variant">Đang tìm...</p>}
            {!searching && results.map((user) => (
              <button key={user.id} type="button" onClick={() => toggleRecipient(user)} className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${selectedIds.has(user.id) ? "border-primary bg-primary-container/50" : "border-outline-variant/20 hover:bg-surface-container"}`}>
                <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-primary text-xs font-bold text-on-primary">
                  {user.image ? <Image src={user.image} alt="" width={40} height={40} className="h-full w-full object-cover" /> : user.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-on-surface">{user.name}</p>
                  <p className="truncate text-xs text-on-surface-variant">{user.email}</p>
                </div>
                <span className={`text-xs font-semibold ${user.pushDevices > 0 ? "text-green-700" : "text-on-surface-variant"}`}>{user.pushDevices} thiết bị</span>
              </button>
            ))}
          </div>
        </section>

        <section className="h-fit rounded-3xl border border-outline-variant/20 bg-surface-container-lowest p-5 shadow-sm">
          <h2 className="font-bold text-on-surface">2. Soạn thông báo</h2>
          <div className="mt-4 space-y-4">
            <label className="block text-sm font-semibold text-on-surface">Tiêu đề
              <input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1.5 w-full rounded-xl border border-outline-variant/30 bg-transparent px-3 py-2.5 outline-none focus:border-primary" placeholder="Ví dụ: Nhắc lịch học hôm nay" />
            </label>
            <label className="block text-sm font-semibold text-on-surface">Nội dung
              <textarea required maxLength={1000} rows={6} value={body} onChange={(event) => setBody(event.target.value)} className="mt-1.5 w-full resize-y rounded-xl border border-outline-variant/30 bg-transparent px-3 py-2.5 outline-none focus:border-primary" placeholder="Nhập nội dung gửi đến học viên..." />
              <span className="mt-1 block text-right text-xs text-on-surface-variant">{body.length}/1000</span>
            </label>
            <label className="block text-sm font-semibold text-on-surface">Đường dẫn khi bấm <span className="font-normal text-on-surface-variant">(không bắt buộc)</span>
              <input maxLength={500} value={link} onChange={(event) => setLink(event.target.value)} className="mt-1.5 w-full rounded-xl border border-outline-variant/30 bg-transparent px-3 py-2.5 outline-none focus:border-primary" placeholder="/home/student/assignments" />
            </label>
          </div>
          {error && <p className="mt-4 rounded-xl bg-error/10 p-3 text-sm text-error">{error}</p>}
          {success && <p className="mt-4 rounded-xl bg-green-100 p-3 text-sm font-semibold text-green-800">{success}</p>}
          <button disabled={sending || selected.length === 0 || !title.trim() || !body.trim()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-on-primary disabled:opacity-50">
            <span className="material-symbols-outlined" style={{ fontSize: 19 }}>send</span>
            {sending ? "Đang gửi..." : `Gửi đến ${selected.length} học viên`}
          </button>
        </section>
      </form>
    </div>
  );
}
