import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePlatformOwner } from "@/lib/platform-owner";

export async function GET(request: Request) {
  const actor = await requirePlatformOwner();
  if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const tenantId = new URL(request.url).searchParams.get("tenantId") ?? undefined;
  const events = await prisma.tenantAuditEvent.findMany({
    where: tenantId ? { tenantId } : undefined,
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true, action: true, reason: true, changes: true, createdAt: true,
      tenant: { select: { id: true, name: true } },
      actor: { select: { name: true, email: true } },
    },
  });
  return NextResponse.json({ events }, { headers: { "Cache-Control": "private, no-store" } });
}
