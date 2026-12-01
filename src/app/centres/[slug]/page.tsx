import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { hasTenantPermission, tenantAccessBySlug } from "@/lib/tenant-access";
import { teachingLanguageNames } from "@/lib/teaching-languages";

const roleNames = { OWNER: "Owner", ADMIN: "Quản trị", TEACHER: "Giáo viên", STUDENT: "Học viên", ACCOUNTANT: "Kế toán" };

export default async function CentrePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug);
  if (!scope) notFound();
  const activeMembers = await prisma.tenantMembership.count({ where: { tenantId: scope.tenant.id, status: "ACTIVE" } });
  const { tenant, user, membership } = scope;
  return <main className="px-5 py-8 sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href="/centres" className="text-sm font-bold text-primary hover:underline">← Tất cả centre của tôi</Link>
    <div className="mt-6 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · Workspace</p><h1 className="mt-2 text-3xl font-extrabold">{tenant.name}</h1>
      <p className="mt-2 text-sm text-on-surface-variant">Xin chào {user.name}. Vai trò của bạn tại centre này: {roleNames[membership.role]}.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{[["Loại", tenant.type === "PERSONAL" ? "Personal Centre" : "Organization"], ["Gói", tenant.plan], ["Ngôn ngữ", teachingLanguageNames(tenant.teachingLanguages).join(", ") || "Chưa cấu hình"], ["Vận hành", tenant.status], ["Thành viên active", String(activeMembers)]].map(([label, value]) => <div key={label} className="rounded-xl bg-surface-container-low p-4"><p className="text-xs text-on-surface-variant">{label}</p><p className="mt-2 text-lg font-bold">{value}</p></div>)}</div>
      <div className="mt-7 flex flex-wrap gap-3">{hasTenantPermission(membership.role, "members.manage") && <Link href={`/centres/${slug}/members`} className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-bold text-on-primary">Quản lý thành viên →</Link>}{membership.role !== "ACCOUNTANT" && <Link href={`/centres/${slug}/classes`} className="inline-flex min-h-11 items-center rounded-xl border border-primary/30 px-5 text-sm font-bold text-primary">Lớp học →</Link>}{membership.role === "STUDENT" && <Link href={`/centres/${slug}/learn`} className="inline-flex min-h-11 items-center rounded-xl border border-primary/30 px-5 text-sm font-bold text-primary">Học tập →</Link>}{hasTenantPermission(membership.role, "courses.manage") && <Link href={`/centres/${slug}/courses`} className="inline-flex min-h-11 items-center rounded-xl border border-primary/30 px-5 text-sm font-bold text-primary">Khóa học →</Link>}{hasTenantPermission(membership.role, "website.manage") && <Link href={`/centres/${slug}/website`} className="inline-flex min-h-11 items-center rounded-xl border border-primary/30 px-5 text-sm font-bold text-primary">Website & blog →</Link>}</div>
      <p className="mt-7 rounded-xl border border-amber-300/40 bg-amber-50 px-4 py-4 text-sm text-amber-950">Membership hiện cấp quyền vào centre. Quyền lớp học, bài tập và tiến độ đang được triển khai riêng và sẽ chỉ mở khi dữ liệu đã được cách ly theo tenant.</p>
    </div>
  </div></main>;
}
