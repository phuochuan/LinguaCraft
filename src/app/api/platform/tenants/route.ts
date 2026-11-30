import { NextResponse } from "next/server";
import { requirePlatformOwner } from "@/lib/platform-owner";
import {
  createPlatformTenant, createTenantSchema,
  listPlatformTenants, updatePlatformTenant, updateTenantSchema,
} from "@/lib/platform-tenants";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const actor = await requirePlatformOwner();
  if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const params = new URL(request.url).searchParams;
  const result = await listPlatformTenants({
    search: params.get("search") ?? undefined,
    type: params.get("type") ?? undefined,
    status: params.get("status") ?? undefined,
  });
  return NextResponse.json(result, { headers: noStore });
}

export async function POST(request: Request) {
  const actor = await requirePlatformOwner();
  if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = createTenantSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Thông tin centre không hợp lệ", details: parsed.error.flatten() }, { status: 400 });
  }
  try {
    const tenant = await createPlatformTenant(actor.id, parsed.data);
    return NextResponse.json({ tenant }, { status: 201, headers: noStore });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Slug centre đã tồn tại" }, { status: 409 });
    }
    throw error;
  }
}

export async function PATCH(request: Request) {
  const actor = await requirePlatformOwner();
  if (!actor) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = updateTenantSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Thông tin cập nhật không hợp lệ", details: parsed.error.flatten() }, { status: 400 });
  }
  const result = await updatePlatformTenant(actor.id, parsed.data);
  if (result.error !== undefined) {
    const errors = {
      NOT_FOUND: [404, "Không tìm thấy centre"],
      TYPE_DOWNGRADE: [400, "Không thể đổi Organization về Personal Centre"],
      NO_CHANGE: [400, "Chưa có thay đổi nào"],
      CONFLICT: [409, "Centre đã được cập nhật ở phiên khác. Hãy tải lại trang"],
    } as const;
    const [status, message] = errors[result.error];
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json(result, { headers: noStore });
}
