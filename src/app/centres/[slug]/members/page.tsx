import { notFound } from "next/navigation";
import { tenantAccessBySlug } from "@/lib/tenant-access";
import { MembersManager } from "@/components/centres/MembersManager";

export default async function MembersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "members.manage");
  if (!scope) notFound();
  return <MembersManager slug={slug} centreName={scope.tenant.name} centreType={scope.tenant.type} actorRole={scope.membership.role} />;
}
