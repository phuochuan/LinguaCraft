import Link from "next/link";
import { notFound } from "next/navigation";
import { tenantAccessBySlug } from "@/lib/tenant-access";
import { CentreWebsite } from "@/components/platform/CentreWebsite";

export default async function CentreWebsitePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "website.manage");
  if (!scope) notFound();
  return <main className="px-5 py-8 sm:px-8"><div className="mx-auto max-w-6xl"><Link href={`/centres/${encodeURIComponent(slug)}`} className="text-sm font-bold text-primary hover:underline">← {scope.tenant.name}</Link><CentreWebsite slug={slug} centreName={scope.tenant.name} canWrite={scope.tenant.status === "ACTIVE" && !["RESTRICTED", "CANCELED"].includes(scope.tenant.billingStatus)} /></div></main>;
}
