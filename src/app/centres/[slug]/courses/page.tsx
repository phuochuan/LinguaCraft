import Link from "next/link";
import { notFound } from "next/navigation";
import { tenantAccessBySlug } from "@/lib/tenant-access";
import { CentreCourses } from "@/components/platform/CentreCourses";

export default async function CentreCoursesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "courses.manage");
  if (!scope) notFound();
  return <main className="px-5 py-8 sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href={`/centres/${slug}`} className="text-sm font-bold text-primary hover:underline">← {scope.tenant.name}</Link>
    <CentreCourses slug={slug} name={scope.tenant.name} languages={scope.tenant.teachingLanguages} canCreate={scope.tenant.status === "ACTIVE" && !["RESTRICTED", "CANCELED"].includes(scope.tenant.billingStatus)} />
  </div></main>;
}
