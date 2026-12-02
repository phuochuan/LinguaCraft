import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { hasTenantPermission, tenantAccessBySlug } from "@/lib/tenant-access";
import { teachingLanguageNames } from "@/lib/teaching-languages";
import { TENANT_ROLE_NAMES } from "@/lib/tenant-roles";
import { Button } from "@/components/ui/button";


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
      <p className="mt-2 text-sm text-on-surface-variant">Xin chào {user.name}. Vai trò của bạn tại centre này: {TENANT_ROLE_NAMES[membership.role]}.</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{[["Loại", tenant.type === "PERSONAL" ? "Personal Centre" : "Organization"], ["Gói", tenant.plan], ["Ngôn ngữ", teachingLanguageNames(tenant.teachingLanguages).join(", ") || "Chưa cấu hình"], ["Vận hành", tenant.status], ["Thành viên active", String(activeMembers)]].map(([label, value]) => <div key={label} className="rounded-xl bg-surface-container-low p-4"><p className="text-xs text-on-surface-variant">{label}</p><p className="mt-2 text-lg font-bold">{value}</p></div>)}</div>
      <div className="mt-7 flex flex-wrap gap-3">{hasTenantPermission(membership.role, "members.manage") && <Button asChild size="lg"><Link href={`/centres/${slug}/members`}>Quản lý thành viên →</Link></Button>}{membership.role !== "ACCOUNTANT" && <Button asChild size="lg" variant="outline"><Link href={`/centres/${slug}/classes`}>Lớp học →</Link></Button>}{membership.role === "STUDENT" && <Button asChild size="lg" variant="outline"><Link href={`/centres/${slug}/learn`}>Học tập →</Link></Button>}{hasTenantPermission(membership.role, "courses.manage") && <Button asChild size="lg" variant="outline"><Link href={`/centres/${slug}/courses`}>Khóa học →</Link></Button>}{hasTenantPermission(membership.role, "website.manage") && <Button asChild size="lg" variant="outline"><Link href={`/centres/${slug}/website`}>Website & blog →</Link></Button>}</div>
      <p className="mt-7 rounded-xl border border-outline-variant/20 bg-surface-container-low px-4 py-4 text-sm text-on-surface-variant">Lớp học, ghi danh và bài tập của centre đã có luồng riêng. Các chức năng học tập kế thừa cần được gắn phạm vi centre trước khi dùng chung cho nhiều trung tâm.</p>
    </div>
  </div></main>;
}
