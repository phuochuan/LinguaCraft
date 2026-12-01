import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const schema = z.object({ action: z.enum(["withdraw", "complete"]), reason: z.string().trim().min(2).max(500) });
type Context = { params: Promise<{ slug: string; classId: string; enrollmentId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const { slug, classId, enrollmentId } = await params;
  const scope = await tenantAccessBySlug(slug, "classes.manage", { write: true });
  if (!scope || !["OWNER", "ADMIN"].includes(scope.membership.role)) return NextResponse.json({ error: "Chỉ Owner hoặc Admin được cập nhật ghi danh" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Cần hành động và lý do hợp lệ" }, { status: 400 });
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenant.id} FOR UPDATE`;
      const actor = await tx.tenantMembership.findFirst({ where: { id: scope.membership.id, userId: scope.user.id, tenantId: scope.tenant.id, status: "ACTIVE", role: { in: ["OWNER", "ADMIN"] } }, select: { id: true, tenant: { select: { status: true, billingStatus: true } } } });
      if (!actor || actor.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(actor.tenant.billingStatus)) return "FORBIDDEN";
      const enrollment = await tx.tenantEnrollment.findFirst({ where: { id: enrollmentId, tenantId: scope.tenant.id, classId, status: "ACTIVE" }, select: { id: true } });
      if (!enrollment) return "NOT_FOUND";
      await tx.tenantEnrollment.update({ where: { id: enrollment.id }, data: { status: parsed.data.action === "withdraw" ? "WITHDRAWN" : "COMPLETED", leftAt: new Date(), leaveReason: parsed.data.reason } });
      await tx.tenantAuditEvent.create({ data: { tenantId: scope.tenant.id, actorId: scope.user.id, action: parsed.data.action === "withdraw" ? "ENROLLMENT_WITHDRAWN" : "ENROLLMENT_COMPLETED", reason: parsed.data.reason, changes: { enrollmentId, classId } } });
      return "UPDATED";
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (result === "FORBIDDEN") return NextResponse.json({ error: "Quyền cập nhật ghi danh đã thay đổi" }, { status: 403 });
    if (result === "NOT_FOUND") return NextResponse.json({ error: "Không tìm thấy ghi danh active trong lớp" }, { status: 404 });
    return NextResponse.json({ updated: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "Ghi danh vừa thay đổi, vui lòng thử lại" }, { status: 409 });
    throw error;
  }
}
