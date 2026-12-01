import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";
import { CentreCourseContent } from "@/components/platform/CentreCourseContent";

export default async function CentreCoursePage({ params }: { params: Promise<{ slug: string; courseId: string }> }) {
  const { slug, courseId } = await params;
  const scope = await tenantAccessBySlug(slug, "courses.manage");
  if (!scope) notFound();
  const course = await prisma.tenantCourse.findFirst({
    where: { id: courseId, tenantId: scope.tenant.id },
    select: { id: true, title: true, languageCode: true, levelLabel: true, description: true, publishedRevisionId: true },
  });
  if (!course) notFound();
  return <main className="px-5 py-8 sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href={`/centres/${encodeURIComponent(slug)}/courses`} className="text-sm font-bold text-primary hover:underline">← Khoá học của {scope.tenant.name}</Link>
    <CentreCourseContent slug={slug} course={course} canEdit={scope.tenant.status === "ACTIVE" && !["RESTRICTED", "CANCELED"].includes(scope.tenant.billingStatus) && scope.tenant.teachingLanguages.includes(course.languageCode)} />
  </div></main>;
}
