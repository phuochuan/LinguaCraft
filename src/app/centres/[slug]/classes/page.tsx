import { notFound } from "next/navigation";
import { tenantAccessBySlug } from "@/lib/tenant-access";
import { ClassesManager } from "@/components/centres/ClassesManager";

export default async function ClassesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug);
  if (!scope || scope.membership.role === "ACCOUNTANT") notFound();
  return <ClassesManager slug={slug} actorRole={scope.membership.role} actorMembershipId={scope.membership.id} />;
}
