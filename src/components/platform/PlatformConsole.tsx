"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { TEACHING_LANGUAGES, teachingLanguageNames } from "@/lib/teaching-languages";

type Tenant = {
  id: string;
  name: string;
  slug: string;
  type: "PERSONAL" | "ORGANIZATION";
  plan: "FREE" | "STARTER" | "PRO" | "BUSINESS";
  status: "ACTIVE" | "SUSPENDED" | "ARCHIVED";
  billingStatus: "TRIAL" | "ACTIVE" | "PAST_DUE" | "RESTRICTED" | "CANCELED";
  ownerName: string;
  ownerEmail: string;
  teachingLanguages: string[];
  createdAt: string;
  memberships: { status: string; userId: string | null }[];
};
type TenantList = {
  tenants: Tenant[];
  total: number;
  personal: number;
  organization: number;
  attention: number;
  truncated: boolean;
};
type AuditEvent = {
  id: string;
  action: string;
  reason: string;
  changes: Record<string, unknown>;
  createdAt: string;
  tenant: { id: string; name: string };
  actor: { name: string; email: string };
};
type View = "overview" | "centres" | "audit";

const typeLabel = { PERSONAL: "Personal Centre", ORGANIZATION: "Organization" };
const statusLabel = { ACTIVE: "Đang hoạt động", SUSPENDED: "Tạm khóa", ARCHIVED: "Lưu trữ" };
const billingLabel = {
  TRIAL: "Dùng thử", ACTIVE: "Đang hiệu lực", PAST_DUE: "Quá hạn",
  RESTRICTED: "Hạn chế", CANCELED: "Đã hủy",
};
const inputClass = "mt-1 w-full rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";
const buttonClass = "inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary hover:brightness-110 disabled:opacity-50";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Yêu cầu không thành công");
  return result as T;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value));
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm font-semibold text-on-surface-variant">{label}{children}</label>;
}

function Metric({ label, value, icon }: { label: string; value: number; icon: string }) {
  return (
    <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-on-surface-variant">{label}</p>
        <span aria-hidden="true" className="material-symbols-outlined text-primary">{icon}</span>
      </div>
      <p className="mt-3 text-3xl font-extrabold">{value}</p>
    </div>
  );
}

export function PlatformConsole({ view }: { view: View }) {
  const [data, setData] = useState<TenantList | null>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Tenant | null>(null);
  const [edit, setEdit] = useState({ name: "", type: "PERSONAL", plan: "FREE", status: "ACTIVE", billingStatus: "TRIAL", teachingLanguages: [] as string[], reason: "" });

  const load = useCallback(async (filters?: { search: string; type: string; status: string }) => {
    setLoading(true);
    setError("");
    try {
      if (view === "audit") {
        const result = await requestJson<{ events: AuditEvent[] }>("/api/platform/audit");
        setEvents(result.events);
      } else {
        const params = new URLSearchParams(filters ?? { search: "", type: "", status: "" });
        const result = await requestJson<TenantList>(`/api/platform/tenants?${params}`);
        setData(result);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được dữ liệu");
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => { void load(); }, [load]);

  function openEdit(tenant: Tenant) {
    setSelected(tenant);
    setEdit({
      name: tenant.name, type: tenant.type, plan: tenant.plan,
      status: tenant.status, billingStatus: tenant.billingStatus,
      teachingLanguages: tenant.teachingLanguages, reason: "",
    });
    setError("");
    setSuccess("");
  }

  async function createCentre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const form = new FormData(event.currentTarget);
      const input = { ...Object.fromEntries(form.entries()), teachingLanguages: form.getAll("teachingLanguages") };
      if (input.teachingLanguages.length === 0) throw new Error("Chọn ít nhất một ngôn ngữ giảng dạy.");
      await requestJson("/api/platform/tenants", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
      });
      setCreateOpen(false);
      setSuccess("Đã tạo centre. Owner đang chờ chấp nhận lời mời; hệ thống hiện chưa gửi email mời.");
      await load({ search, type, status });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tạo được centre");
    } finally {
      setBusy(false);
    }
  }

  function toggleEditLanguage(code: string) {
    setEdit((current) => ({
      ...current,
      teachingLanguages: current.teachingLanguages.includes(code)
        ? current.teachingLanguages.filter((item) => item !== code)
        : [...current.teachingLanguages, code],
    }));
  }

  async function saveCentre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      if (edit.teachingLanguages.length === 0) throw new Error("Chọn ít nhất một ngôn ngữ giảng dạy.");
      await requestJson("/api/platform/tenants", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, ...edit }),
      });
      setSelected(null);
      setSuccess("Đã cập nhật centre và ghi nhật ký nền tảng.");
      await load({ search, type, status });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không cập nhật được centre");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · Platform Owner</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">
            {view === "overview" ? "Tổng quan nền tảng" : view === "centres" ? "Tất cả centre" : "Nhật ký nền tảng"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-on-surface-variant">
            {view === "audit" ? "Theo dõi thay đổi có người thực hiện và lý do." : "Quản lý Organization và Personal Centre từ một không gian riêng."}
          </p>
        </div>
        {view !== "audit" && <button type="button" onClick={() => { setCreateOpen(true); setError(""); }} className={buttonClass}>+ Tạo centre</button>}
      </div>

      <div className="mb-6 rounded-xl border border-amber-300/40 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        Khóa học, lớp và bài tập mới của LinguaCraft được gắn riêng theo từng centre. Các bài luyện HSK kế thừa vẫn là khu tự học độc lập, chưa thuộc centre.
      </div>
      {error && <p role="alert" className="mb-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {success && <p role="status" className="mb-5 rounded-xl border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">{success}</p>}

      {view !== "audit" && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Tổng centre" value={data?.total ?? 0} icon="domain" />
            <Metric label="Organization" value={data?.organization ?? 0} icon="corporate_fare" />
            <Metric label="Personal Centre" value={data?.personal ?? 0} icon="person" />
            <Metric label="Cần chú ý" value={data?.attention ?? 0} icon="notification_important" />
          </div>
          {view === "overview" && <div className="mb-6 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5">
            <h2 className="text-lg font-bold">Điều hành centre</h2>
            <p className="mt-2 text-sm text-on-surface-variant">Tạo và quản lý chủ sở hữu, loại centre, gói, trạng thái vận hành và hợp đồng. Mọi thay đổi đều có nhật ký.</p>
            <Link href="/platform/centres" className="mt-4 inline-flex text-sm font-bold text-primary hover:underline">Xem tất cả centre →</Link>
          </div>}
          {view === "centres" && <form onSubmit={(event) => { event.preventDefault(); void load({ search, type, status }); }} className="mb-5 grid gap-3 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 md:grid-cols-[1fr_180px_180px_auto] md:items-end">
            <Field label="Tìm centre hoặc email owner"><input className={inputClass} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tên, slug, email" /></Field>
            <Field label="Loại"><select className={inputClass} value={type} onChange={(event) => setType(event.target.value)}><option value="">Tất cả</option><option value="ORGANIZATION">Organization</option><option value="PERSONAL">Personal Centre</option></select></Field>
            <Field label="Trạng thái"><select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Tất cả</option><option value="ACTIVE">Hoạt động</option><option value="SUSPENDED">Tạm khóa</option><option value="ARCHIVED">Lưu trữ</option></select></Field>
            <button className={buttonClass} type="submit">Lọc centre</button>
          </form>}
          <section aria-label="Danh sách centre" className="overflow-hidden rounded-2xl border border-outline-variant/20 bg-surface-container-lowest">
            <div className="flex items-center justify-between border-b border-outline-variant/20 px-5 py-4">
              <h2 className="font-bold">{view === "overview" ? "Centre mới" : "Danh sách centre"}</h2>
              {loading && <span role="status" className="text-sm text-on-surface-variant">Đang tải…</span>}
            </div>
            {!loading && data?.tenants.length === 0 && <p className="px-5 py-10 text-center text-sm text-on-surface-variant">Chưa có centre phù hợp.</p>}
            {data?.tenants && data.tenants.length > 0 && <div className="overflow-x-auto" tabIndex={0} aria-label="Bảng centre có thể cuộn ngang">
              <table className="min-w-[850px] w-full text-left text-sm">
                <thead className="bg-surface-container-low text-xs uppercase tracking-wide text-on-surface-variant"><tr><th className="px-5 py-3">Centre</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3">Loại / gói</th><th className="px-4 py-3">Ngôn ngữ</th><th className="px-4 py-3">Vận hành</th><th className="px-4 py-3">Hợp đồng</th><th className="px-4 py-3">Thao tác</th></tr></thead>
                <tbody>{(view === "overview" ? data.tenants.slice(0, 6) : data.tenants).map((tenant) => <tr key={tenant.id} className="border-t border-outline-variant/15 align-top">
                  <td className="px-5 py-4"><p className="font-bold">{tenant.name}</p><p className="mt-1 text-xs text-on-surface-variant">/{tenant.slug}</p></td>
                  <td className="px-4 py-4"><p>{tenant.ownerName}</p><p className="mt-1 text-xs text-on-surface-variant">{tenant.ownerEmail}</p><p className="mt-1 text-xs text-amber-700">{tenant.memberships[0]?.status === "ACTIVE" ? "Đã liên kết tài khoản" : "Chờ kích hoạt"}</p></td>
                  <td className="px-4 py-4"><p>{typeLabel[tenant.type]}</p><p className="mt-1 text-xs text-on-surface-variant">{tenant.plan}</p></td>
                  <td className="px-4 py-4">{teachingLanguageNames(tenant.teachingLanguages).join(", ") || "Chưa cấu hình"}</td>
                  <td className="px-4 py-4">{statusLabel[tenant.status]}</td>
                  <td className="px-4 py-4">{billingLabel[tenant.billingStatus]}</td>
                  <td className="px-4 py-4"><div className="flex flex-col gap-2"><Link href={`/platform/centres/${tenant.id}`} className="font-bold text-primary hover:underline">Xem chi tiết</Link><button type="button" className="text-left font-semibold text-on-surface-variant hover:underline" onClick={() => openEdit(tenant)}>Sửa cấu hình</button></div></td>
                </tr>)}</tbody>
              </table>
            </div>}
            {data?.truncated && <p className="border-t border-outline-variant/20 px-5 py-3 text-xs text-on-surface-variant">Hiển thị 100 centre đầu tiên. Dùng bộ lọc để tìm centre khác.</p>}
          </section>
        </>
      )}

      {view === "audit" && <section className="overflow-hidden rounded-2xl border border-outline-variant/20 bg-surface-container-lowest">
        <h2 className="border-b border-outline-variant/20 px-5 py-4 font-bold">100 thay đổi gần nhất</h2>
        {loading && <p role="status" className="px-5 py-7 text-sm">Đang tải nhật ký…</p>}
        {!loading && events.length === 0 && <p className="px-5 py-10 text-center text-sm text-on-surface-variant">Chưa có thay đổi.</p>}
        <ul>{events.map((entry) => <li key={entry.id} className="border-t border-outline-variant/15 px-5 py-4 text-sm">
          <div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{entry.tenant.name} · {entry.action === "TENANT_CREATED" ? "Tạo centre" : "Cập nhật centre"}</p><time className="text-xs text-on-surface-variant">{formatDate(entry.createdAt)}</time></div>
          <p className="mt-1 text-on-surface-variant">{entry.actor.name} ({entry.actor.email}) · {entry.reason}</p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-container p-3 text-xs text-on-surface-variant">{JSON.stringify(entry.changes, null, 2)}</pre>
        </li>)}</ul>
      </section>}

      {createOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}>
        <div role="dialog" aria-modal="true" aria-labelledby="create-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-surface-container-lowest p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><h2 id="create-title" className="text-xl font-extrabold">Tạo centre mới</h2><p className="mt-1 text-sm text-on-surface-variant">Centre khởi tạo trống, có một owner.</p></div><button type="button" onClick={() => setCreateOpen(false)} aria-label="Đóng" className="rounded-lg p-2 hover:bg-surface-container"><span aria-hidden="true" className="material-symbols-outlined">close</span></button></div>
          {error && <p role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <form onSubmit={createCentre} className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Tên centre"><input name="name" required minLength={2} maxLength={120} className={inputClass} /></Field>
            <Field label="Slug"><input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={63} className={inputClass} placeholder="ten-centre" /></Field>
            <Field label="Loại"><select name="type" className={inputClass}><option value="PERSONAL">Personal Centre</option><option value="ORGANIZATION">Organization</option></select></Field>
            <Field label="Gói khởi tạo"><select name="plan" className={inputClass}><option value="FREE">Free</option><option value="STARTER">Starter</option><option value="PRO">Pro</option><option value="BUSINESS">Business</option></select></Field>
            <Field label="Tên owner"><input name="ownerName" required minLength={2} maxLength={120} className={inputClass} /></Field>
            <Field label="Email owner"><input name="ownerEmail" type="email" required maxLength={254} className={inputClass} /></Field>
            <fieldset className="sm:col-span-2"><legend className="text-sm font-semibold text-on-surface-variant">Ngôn ngữ giảng dạy (chọn ít nhất một)</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{TEACHING_LANGUAGES.map((language) => <label key={language.code} className="flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant/30 px-3 text-sm"><input type="checkbox" name="teachingLanguages" value={language.code} />{language.name}</label>)}</div></fieldset>
            <p className="sm:col-span-2 text-xs text-on-surface-variant">Owner chấp nhận lời mời trong Trung tâm của tôi. Email mời chưa được gửi tự động.</p>
            <div className="sm:col-span-2 flex justify-end gap-3"><button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl px-4 py-2.5 text-sm font-semibold hover:bg-surface-container">Hủy</button><button disabled={busy} className={buttonClass}>{busy ? "Đang tạo…" : "Tạo centre"}</button></div>
          </form>
        </div>
      </div>}

      {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
        <div role="dialog" aria-modal="true" aria-labelledby="edit-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-surface-container-lowest p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><h2 id="edit-title" className="text-xl font-extrabold">Quản lý {selected.name}</h2><p className="mt-1 text-sm text-on-surface-variant">Owner: {selected.ownerName} · {selected.ownerEmail}</p></div><button type="button" onClick={() => setSelected(null)} aria-label="Đóng" className="rounded-lg p-2 hover:bg-surface-container"><span aria-hidden="true" className="material-symbols-outlined">close</span></button></div>
          {error && <p role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <form onSubmit={saveCentre} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Tên centre"><input required minLength={2} maxLength={120} value={edit.name} onChange={(event) => setEdit({ ...edit, name: event.target.value })} className={inputClass} /></Field></div>
            <Field label="Loại"><select value={edit.type} onChange={(event) => setEdit({ ...edit, type: event.target.value })} className={inputClass}><option value="PERSONAL" disabled={selected.type === "ORGANIZATION"}>Personal Centre</option><option value="ORGANIZATION">Organization</option></select></Field>
            <Field label="Gói"><select value={edit.plan} onChange={(event) => setEdit({ ...edit, plan: event.target.value })} className={inputClass}><option value="FREE">Free</option><option value="STARTER">Starter</option><option value="PRO">Pro</option><option value="BUSINESS">Business</option></select></Field>
            <Field label="Trạng thái vận hành"><select value={edit.status} onChange={(event) => setEdit({ ...edit, status: event.target.value })} className={inputClass}><option value="ACTIVE">Hoạt động</option><option value="SUSPENDED">Tạm khóa</option><option value="ARCHIVED">Lưu trữ</option></select></Field>
            <Field label="Trạng thái hợp đồng"><select value={edit.billingStatus} onChange={(event) => setEdit({ ...edit, billingStatus: event.target.value })} className={inputClass}><option value="TRIAL">Dùng thử</option><option value="ACTIVE">Hiệu lực</option><option value="PAST_DUE">Quá hạn</option><option value="RESTRICTED">Hạn chế</option><option value="CANCELED">Đã hủy</option></select></Field>
            <fieldset className="sm:col-span-2"><legend className="text-sm font-semibold text-on-surface-variant">Ngôn ngữ giảng dạy</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{TEACHING_LANGUAGES.map((language) => <label key={language.code} className="flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant/30 px-3 text-sm"><input type="checkbox" checked={edit.teachingLanguages.includes(language.code)} onChange={() => toggleEditLanguage(language.code)} />{language.name}</label>)}</div></fieldset>
            <div className="sm:col-span-2"><Field label="Lý do thay đổi"><textarea required minLength={8} maxLength={500} rows={3} value={edit.reason} onChange={(event) => setEdit({ ...edit, reason: event.target.value })} className={inputClass} /></Field></div>
            <p className="sm:col-span-2 text-xs text-on-surface-variant">Nâng Personal lên Organization giữ nguyên ID, owner và dữ liệu. Trạng thái và gói hiện chỉ là metadata nền tảng.</p>
            <div className="sm:col-span-2 flex justify-end gap-3"><button type="button" onClick={() => setSelected(null)} className="rounded-xl px-4 py-2.5 text-sm font-semibold hover:bg-surface-container">Hủy</button><button disabled={busy} className={buttonClass}>{busy ? "Đang lưu…" : "Lưu thay đổi"}</button></div>
          </form>
        </div>
      </div>}
    </>
  );
}
