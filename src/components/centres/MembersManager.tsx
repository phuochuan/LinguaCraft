"use client";

import { useCallback, useEffect, useState } from "react";

type Member = { id: string; inviteEmail: string; role: "OWNER" | "ADMIN" | "TEACHER" | "STUDENT" | "ACCOUNTANT"; status: "INVITED" | "ACTIVE" | "SUSPENDED" | "REMOVED" | "EXPIRED" | "REVOKED"; expiresAt: string | null; userId: string | null; user: { name: string } | null };
const roleNames: Record<Member["role"], string> = { OWNER: "Owner", ADMIN: "Quản trị", TEACHER: "Giáo viên", STUDENT: "Học viên", ACCOUNTANT: "Kế toán" };
const statusNames: Record<Member["status"], string> = { INVITED: "Chờ nhận lời mời", ACTIVE: "Đang hoạt động", SUSPENDED: "Tạm khóa", REMOVED: "Đã rời centre", EXPIRED: "Hết hạn", REVOKED: "Đã thu hồi" };

export function MembersManager({ slug, centreName, centreType, actorRole }: { slug: string; centreName: string; centreType: "PERSONAL" | "ORGANIZATION"; actorRole: Member["role"] }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "TEACHER" | "STUDENT" | "ACCOUNTANT">("STUDENT");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/centres/${encodeURIComponent(slug)}/members`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không tải được thành viên");
      setMembers(body.members);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được thành viên"); }
    finally { setLoading(false); }
  }, [slug]);
  useEffect(() => { void load(); }, [load]);

  async function invite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/centres/${encodeURIComponent(slug)}/members`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, role }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không gửi được lời mời");
      setEmail(""); setMessage("Đã tạo lời mời. Người được mời sẽ thấy centre sau khi đăng nhập bằng email này."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không gửi được lời mời"); }
    finally { setBusy(false); }
  }

  async function change(member: Member, action: string, nextRole?: Member["role"]) {
    if (action === "transfer_owner" && !window.confirm(`Chuyển quyền Owner của ${centreName} cho ${member.inviteEmail}? Bạn sẽ mất quyền quản lý centre.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/centres/${encodeURIComponent(slug)}/members/${encodeURIComponent(member.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...(nextRole ? { role: nextRole } : {}) }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không cập nhật được thành viên");
      if (action === "transfer_owner") { window.location.href = "/centres"; return; }
      setMessage("Đã cập nhật thành viên."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không cập nhật được thành viên"); }
    finally { setBusy(false); }
  }

  const choices = centreType === "PERSONAL" ? [["STUDENT", "Học viên"]] : [["STUDENT", "Học viên"], ["TEACHER", "Giáo viên"], ["ACCOUNTANT", "Kế toán"], ...(actorRole === "OWNER" ? [["ADMIN", "Quản trị"]] : [])];
  const active = members.filter((member) => member.status === "ACTIVE");
  const pending = members.filter((member) => member.status === "INVITED");
  return <main className="px-5 py-8 sm:px-8"><div className="mx-auto max-w-6xl space-y-6">
    <header><p className="text-xs font-bold uppercase tracking-widest text-primary">{centreName} · Thành viên</p><h1 className="mt-2 text-3xl font-extrabold">Quản lý thành viên</h1><p className="mt-2 text-sm text-on-surface-variant">Membership cấp quyền vào centre. Ghi danh vào lớp là một bước riêng.</p></header>
    {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{message}</p>}
    <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><h2 className="text-lg font-bold">Mời người mới</h2><p className="mt-1 text-sm text-on-surface-variant">Lời mời có hiệu lực 7 ngày và xuất hiện trong “Centre của tôi” khi người được mời đăng nhập đúng email.</p><form onSubmit={(event) => void invite(event)} className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end"><label className="grid gap-2 text-sm font-semibold">Email<input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-11 rounded-xl border border-outline-variant/40 bg-white px-3 font-normal" /></label><label className="grid gap-2 text-sm font-semibold">Vai trò<select value={role} onChange={(event) => setRole(event.target.value as typeof role)} className="min-h-11 rounded-xl border border-outline-variant/40 bg-white px-3 font-normal">{choices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-on-primary disabled:opacity-50">{busy ? "Đang xử lý…" : "Tạo lời mời"}</button></form></section>
    <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><h2 className="text-lg font-bold">Đang hoạt động <span className="text-sm font-normal text-on-surface-variant">({active.length})</span></h2><div className="mt-4 space-y-3">{loading ? <p role="status">Đang tải thành viên…</p> : active.length === 0 ? <p className="text-sm text-on-surface-variant">Chưa có thành viên hoạt động.</p> : active.map((member) => <article key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant/20 p-4"><div><p className="font-semibold">{member.user?.name || member.inviteEmail}</p><p className="text-sm text-on-surface-variant">{member.inviteEmail} · {roleNames[member.role]}</p></div><div className="flex flex-wrap gap-2">{member.role !== "OWNER" && <>{(actorRole === "OWNER" || member.role !== "ADMIN") && <label className="flex items-center gap-2 text-xs text-on-surface-variant">Vai trò<select aria-label={`Vai trò của ${member.inviteEmail}`} disabled={busy} value={member.role} onChange={(event) => void change(member, "change_role", event.target.value as Member["role"])} className="min-h-11 rounded-xl border border-outline-variant/30 bg-white px-2 text-sm text-on-surface">{choices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}<button disabled={busy} onClick={() => void change(member, "suspend")} className="min-h-11 rounded-xl border border-outline-variant/30 px-3 text-sm font-semibold disabled:opacity-50">Tạm khóa</button><button disabled={busy} onClick={() => void change(member, "remove")} className="min-h-11 rounded-xl border border-red-300 px-3 text-sm font-semibold text-red-700 disabled:opacity-50">Gỡ</button>{actorRole === "OWNER" && member.userId && <button disabled={busy} onClick={() => void change(member, "transfer_owner")} className="min-h-11 rounded-xl border border-primary/30 px-3 text-sm font-semibold text-primary disabled:opacity-50">Chuyển Owner</button>}</>}</div></article>)}</div></section>
    <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><h2 className="text-lg font-bold">Lời mời đang chờ <span className="text-sm font-normal text-on-surface-variant">({pending.length})</span></h2><div className="mt-4 space-y-3">{pending.length === 0 ? <p className="text-sm text-on-surface-variant">Không có lời mời đang chờ.</p> : pending.map((member) => <article key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant/20 p-4"><div><p className="font-semibold">{member.inviteEmail}</p><p className="text-sm text-on-surface-variant">{roleNames[member.role]} · Hết hạn {member.expiresAt ? new Date(member.expiresAt).toLocaleDateString("vi-VN") : "chưa đặt"}</p></div><button disabled={busy} onClick={() => void change(member, "revoke")} className="min-h-11 rounded-xl border border-red-300 px-3 text-sm font-semibold text-red-700 disabled:opacity-50">Thu hồi</button></article>)}</div></section>
    {members.some((member) => ["SUSPENDED", "REMOVED", "EXPIRED", "REVOKED"].includes(member.status)) && <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><h2 className="text-lg font-bold">Lịch sử và tạm khóa</h2><div className="mt-4 space-y-3">{members.filter((member) => ["SUSPENDED", "REMOVED", "EXPIRED", "REVOKED"].includes(member.status)).map((member) => <article key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant/20 p-4"><div><p className="font-semibold">{member.inviteEmail}</p><p className="text-sm text-on-surface-variant">{roleNames[member.role]} · {statusNames[member.status]}</p></div><button disabled={busy} onClick={() => void change(member, member.status === "SUSPENDED" ? "activate" : "resend")} className="min-h-11 rounded-xl border border-primary/30 px-3 text-sm font-semibold text-primary disabled:opacity-50">{member.status === "SUSPENDED" ? "Kích hoạt" : "Mời lại"}</button></article>)}</div></section>}
  </div></main>;
}
