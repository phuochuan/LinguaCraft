import { notFound } from "next/navigation";
import { tenantAccessBySlug } from "@/lib/tenant-access";
import { CentreAssignments } from "@/components/centres/CentreAssignments";

export default async function CentreAssignmentsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug);
  if (!scope || scope.membership.role === "ACCOUNTANT") notFound();
  return <CentreAssignments slug={slug} centreName={scope.tenant.name} />;
}
