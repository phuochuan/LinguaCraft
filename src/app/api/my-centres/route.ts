import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticatedUser } from "@/lib/tenant-access";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET() {
  const user = await authenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const email = user.email.trim().toLowerCase();
  const memberships = await prisma.tenantMembership.findMany({
    where: {
      OR: [
        { userId: user.id, status: "ACTIVE" },
        { inviteEmail: email, status: "INVITED", OR: [{ userId: null }, { userId: user.id }] },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, status: true, role: true, expiresAt: true,
      tenant: { select: {
        id: true, name: true, slug: true, type: true, plan: true,
        status: true, billingStatus: true, teachingLanguages: true,
      } },
    },
  });
  return NextResponse.json({ memberships }, { headers: noStore });
}
