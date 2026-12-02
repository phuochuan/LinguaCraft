import Link from "next/link";
import { notFound } from "next/navigation";
import { getPlatformTenantDetail } from "@/lib/platform-tenant-detail";
import { teachingLanguageNames } from "@/lib/teaching-languages";

export const dynamic = "force-dynamic";

const modules = [
  { name: "Thành viên và phân quyền", ready: true },
  { name: "Khóa học và bài học", ready: true },
  { name: "Lớp và ghi danh", ready: true },
  { name: "Bài tập và chấm bài", ready: true },
  { name: "Website và blog", ready: true },
  { name: "Lịch học và điểm danh", ready: false },
  { name: "Tiến độ và báo cáo", ready: false },
  { name: "AI và học phí", ready: false },
] as const;

function date(value: Date | null | undefined) {
  return value ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(value) : "Chưa có";
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5"><p className="text-sm text-on-surface-variant">{label}</p><p className="mt-2 text-3xl font-extrabold">{value}</p></div>;
}

export default async function PlatformCentreDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getPlatformTenantDetail(id);
  if (!detail) notFound();
  const { tenant, usage, audit } = detail;
  const publicVisible = tenant.status === "ACTIVE" && !!tenant.publicSite?.publishedAt;

  return <div className="space-y-7">
    <div>
      <Link href="/platform/centres" className="text-sm font-bold text-primary hover:underline">← Tất cả centre</Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-widest text-primary">Hồ sơ vận hành · {tenant.type === "PERSONAL" ? "Personal Centre" : "Organization"}</p><h1 className="mt-1 text-3xl font-extrabold tracking-tight">{tenant.name}</h1><p className="mt-2 text-sm text-on-surface-variant">/{tenant.slug} · ID: {tenant.id}</p></div>
        {publicVisible && <Link href={`/c/${tenant.slug}`} className="rounded-xl border border-outline-variant/30 px-4 py-2.5 text-sm font-bold hover:bg-surface-container">Xem website công khai ↗</Link>}
      </div>
    </div>

    <section aria-labelledby="operation-title" className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6">
      <h2 id="operation-title" className="text-xl font-bold">Thông tin và vận hành</h2>
      <dl className="mt-5 grid gap-5 text-sm sm:grid-cols-2 xl:grid-cols-3">
        <div><dt className="text-on-surface-variant">Admin centre chính</dt><dd className="mt-1 font-semibold">{tenant.ownerName} · {tenant.ownerEmail}</dd><dd className="text-xs text-on-surface-variant">{tenant.memberships[0]?.status === "ACTIVE" ? "Đã chấp nhận lời mời" : "Chưa kích hoạt lời mời"}</dd></div>
        <div><dt className="text-on-surface-variant">Ngôn ngữ giảng dạy</dt><dd className="mt-1 font-semibold">{teachingLanguageNames(tenant.teachingLanguages).join(", ") || "Chưa cấu hình"}</dd></div>
        <div><dt className="text-on-surface-variant">Trạng thái centre</dt><dd className="mt-1 font-semibold">{tenant.status}</dd></div>
        <div><dt className="text-on-surface-variant">Gói / hợp đồng</dt><dd className="mt-1 font-semibold">{tenant.plan} · {tenant.billingStatus}</dd></div>
        <div><dt className="text-on-surface-variant">Tạo / cập nhật</dt><dd className="mt-1 font-semibold">{date(tenant.createdAt)} / {date(tenant.updatedAt)}</dd></div>
        <div><dt className="text-on-surface-variant">Website</dt><dd className="mt-1 font-semibold">{publicVisible ? `Đã xuất bản · ${date(tenant.publicSite?.publishedAt)}` : tenant.publicSite?.publishedAt ? "Đang ẩn vì centre không hoạt động" : "Chưa xuất bản"}</dd></div>
      </dl>
      <p className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Gói và trạng thái hợp đồng hiện là metadata. Hệ thống chưa có entitlement, quota hoặc thanh toán tự động.</p>
    </section>

    <section aria-labelledby="usage-title"><h2 id="usage-title" className="mb-4 text-xl font-bold">Quy mô sử dụng của centre</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Metric label="Thành viên active" value={usage.membersActive} /><Metric label="Lời mời đang chờ" value={usage.membersInvited} />
      <Metric label="Admin centre" value={usage.admins} /><Metric label="Giáo viên" value={usage.teachers} />
      <Metric label="Học sinh" value={usage.students} /><Metric label="Khóa đã xuất bản" value={usage.coursesPublished} />
      <Metric label="Khóa nháp" value={usage.coursesDraft} /><Metric label="Lớp đang mở" value={usage.classesActive} />
      <Metric label="Lớp đã đóng" value={usage.classesClosed} /><Metric label="Ghi danh active" value={usage.enrollmentsActive} />
      <Metric label="Bài tập" value={usage.assignments} /><Metric label="Lượt nộp bài" value={usage.submissions} />
      <Metric label="Bài học đã hoàn thành" value={usage.lessonsCompleted} />
    </div></section>

    <section aria-labelledby="features-title" className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6"><h2 id="features-title" className="text-xl font-bold">Chức năng</h2><p className="mt-1 text-sm text-on-surface-variant">Trạng thái triển khai chung của hệ thống. Chưa có cấu hình bật/tắt riêng theo centre.</p><ul className="mt-4 grid gap-2 sm:grid-cols-2">{modules.map((module) => <li key={module.name} className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3 text-sm"><span className="font-semibold">{module.name}</span><span className={module.ready ? "text-emerald-700" : "text-amber-700"}>{module.ready ? "Đã triển khai" : "Chưa triển khai"}</span></li>)}</ul></section>

    <div className="grid gap-5 lg:grid-cols-2"><section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5"><h2 className="text-xl font-bold">Website và blog</h2><p className="mt-3 text-sm">Website: {publicVisible ? "Công khai" : "Chưa công khai"}</p><p className="mt-2 text-sm">Bài blog đã xuất bản: {usage.postsPublished} · Bản nháp: {usage.postsDraft}</p></section><section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5"><h2 className="text-xl font-bold">Nhật ký gần đây</h2>{audit.length ? <ul className="mt-3 space-y-3">{audit.map((event) => <li key={event.id} className="border-t border-outline-variant/20 pt-3 text-sm"><strong>{event.action}</strong> · {event.actor.name}<p className="text-on-surface-variant">{event.reason} · {date(event.createdAt)}</p></li>)}</ul> : <p className="mt-3 text-sm text-on-surface-variant">Chưa có sự kiện.</p>}</section></div>
  </div>;
}
