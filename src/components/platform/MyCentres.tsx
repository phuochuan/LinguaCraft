"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { teachingLanguageNames } from "@/lib/teaching-languages";

type Membership = {
  id: string;
  status: "ACTIVE" | "INVITED";
  tenant: {
    id: string; name: string; slug: string;
    type: "PERSONAL" | "ORGANIZATION";
    plan: string; status: string; billingStatus: string; teachingLanguages: string[];
  };
};

export function MyCentres({ name }: { name: string }) {
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/my-centres", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Không tải được centre");
      setMemberships(result.memberships);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được centre");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function accept(tenantId: string) {
    setBusyId(tenantId);
    setError("");
    try {
      const response = await fetch("/api/my-centres/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Không chấp nhận được lời mời");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không chấp nhận được lời mời");
    } finally {
      setBusyId("");
    }
  }

  return (
    <main className="min-h-screen bg-surface-container-low px-5 py-8 text-on-surface sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · Workspace</p><h1 className="mt-2 text-3xl font-extrabold">Trung tâm của tôi</h1><p className="mt-2 text-sm text-on-surface-variant">Xin chào {name}. Chọn centre đã nhận quyền owner hoặc chấp nhận lời mời đang chờ.</p></div>
          <Link href="/" className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-4 py-2.5 text-sm font-semibold hover:bg-surface-container">Về trang chủ</Link>
        </div>
        {error && <p role="alert" className="mt-6 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
        {loading && <p role="status" className="mt-8 text-sm text-on-surface-variant">Đang tải centre…</p>}
        {!loading && memberships.length === 0 && <div className="mt-8 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-8 text-center"><h2 className="text-lg font-bold">Chưa có centre</h2><p className="mt-2 text-sm text-on-surface-variant">Khi Platform Owner mời email tài khoản này làm owner, lời mời sẽ xuất hiện ở đây.</p></div>}
        <div className="mt-7 grid gap-4 md:grid-cols-2">
          {memberships.map(({ id, status, tenant }) => <article key={id} className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6">
            <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">{tenant.type === "PERSONAL" ? "Personal Centre" : "Organization"}</p><h2 className="mt-1 text-xl font-extrabold">{tenant.name}</h2><p className="mt-1 text-xs text-on-surface-variant">/{tenant.slug} · {tenant.plan}</p></div><span className="rounded-full bg-surface-container px-3 py-1 text-xs font-bold">{status === "ACTIVE" ? "Owner" : "Lời mời"}</span></div>
            <p className="mt-5 text-sm text-on-surface-variant">Vận hành: {tenant.status} · Hợp đồng: {tenant.billingStatus}</p>
            <p className="mt-2 text-sm text-on-surface-variant">Ngôn ngữ: {teachingLanguageNames(tenant.teachingLanguages).join(", ") || "Chưa cấu hình"}</p>
            {status === "INVITED" && (tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(tenant.billingStatus)) && <p className="mt-2 text-xs text-amber-800">Centre đang tạm dừng; chưa thể chấp nhận lời mời.</p>}
            <div className="mt-5">{status === "ACTIVE" ? <Link href={`/centres/${tenant.slug}`} className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary">Mở centre</Link> : <button type="button" disabled={busyId === tenant.id || tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(tenant.billingStatus)} onClick={() => void accept(tenant.id)} className="min-h-11 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary disabled:opacity-50">{busyId === tenant.id ? "Đang xử lý…" : "Chấp nhận lời mời"}</button>}</div>
          </article>)}
        </div>
        <p className="mt-7 text-xs text-on-surface-variant">Quyền học tập độc lập của bạn được giữ riêng. Centre mới hiện chỉ có trang thông tin cho tới khi dữ liệu học tập được chuyển đổi theo tenant.</p>
      </div>
    </main>
  );
}
