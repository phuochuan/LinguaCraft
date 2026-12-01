import Link from "next/link";
import { notFound } from "next/navigation";
import { ownerTenantBySlug } from "@/lib/tenant-access";
import { teachingLanguageNames } from "@/lib/teaching-languages";

export default async function CentrePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scope = await ownerTenantBySlug(slug);
  if (!scope) notFound();
  const { tenant, user } = scope;
  const activeMembers = tenant.memberships.filter((member) => member.status === "ACTIVE").length;

  return (
    <main className="px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/centres" className="text-sm font-bold text-primary hover:underline">← Tất cả centre của tôi</Link>
        <div className="mt-6 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · Workspace</p>
          <h1 className="mt-2 text-3xl font-extrabold">{tenant.name}</h1>
          <p className="mt-2 text-sm text-on-surface-variant">Xin chào {user.name}. Bạn là owner của centre này.</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Loại", tenant.type === "PERSONAL" ? "Personal Centre" : "Organization"],
              ["Gói", tenant.plan],
              ["Ngôn ngữ", teachingLanguageNames(tenant.teachingLanguages).join(", ") || "Chưa cấu hình"],
              ["Vận hành", tenant.status],
              ["Thành viên active", String(activeMembers)],
            ].map(([label, value]) => <div key={label} className="rounded-xl bg-surface-container-low p-4"><p className="text-xs text-on-surface-variant">{label}</p><p className="mt-2 text-lg font-bold">{value}</p></div>)}
          </div>
          <div className="mt-7 flex flex-wrap gap-3"><Link href={`/centres/${tenant.slug}/courses`} className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 text-sm font-bold text-on-primary">Khoá học của centre →</Link><Link href={`/centres/${tenant.slug}/website`} className="inline-flex min-h-11 items-center rounded-xl border border-primary/30 px-5 text-sm font-bold text-primary hover:bg-primary-container/40">Website & blog →</Link></div>
          <div className="mt-7 rounded-xl border border-amber-300/40 bg-amber-50 px-4 py-4 text-sm text-amber-950">
            Workspace hiện chỉ đọc thông tin centre. Các khoá học, lớp, bài tập và dữ liệu học tập kế thừa chưa được gắn tenant; cần chuyển đổi và kiểm tra cách ly phía server trước khi mở chức năng quản lý tại đây.
          </div>
        </div>
      </div>
    </main>
  );
}
