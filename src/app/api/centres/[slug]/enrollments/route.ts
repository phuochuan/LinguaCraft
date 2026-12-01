import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

type Context = { params: Promise<{ slug: string }> };

export async function GET(request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "classes.manage");
  if (!scope || !["OWNER", "ADMIN"].includes(scope.membership.role)) return NextResponse.json({ error: "Không có quyền xem ghi danh" }, { status: 403 });
  const studentMembershipId = new URL(request.url).searchParams.get("studentMembershipId");
  if (!studentMembershipId || studentMembershipId.length > 100) return NextResponse.json({ error: "Thiếu học viên" }, { status: 400 });
  const enrollments = await prisma.tenantEnrollment.findMany({
    where: { tenantId: scope.tenant.id, studentMembershipId, status: "ACTIVE" },
    select: { id: true, classId: true, class: { select: { name: true, status: true } } },
    orderBy: { joinedAt: "desc" },
  });
  return NextResponse.json({ enrollments }, { headers: { "Cache-Control": "private, no-store" } });
}
