import { redirect } from "next/navigation";
import { authenticatedUser } from "@/lib/tenant-access";
import { MyCentres } from "@/components/platform/MyCentres";

export default async function CentresPage() {
  const user = await authenticatedUser();
  if (!user) redirect("/login?callbackUrl=%2Fcentres");
  return <MyCentres name={user.name} />;
}
