import { NextResponse } from "next/server";
import { requirePlatformOwner } from "@/lib/platform-owner";
import { getPlatformTenantDetail } from "@/lib/platform-tenant-detail";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePlatformOwner();
  if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const detail = await getPlatformTenantDetail(id);
  if (!detail) return NextResponse.json({ error: "Centre không tồn tại" }, { status: 404 });
  return NextResponse.json(detail, { headers: { "Cache-Control": "private, no-store" } });
}
