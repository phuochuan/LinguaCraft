import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const schema = z.object({ studentMembershipId: z.string().min(1), fromEnrollmentId: z.string().min(1).optional(), reason: z.string().trim().min(2).max(500).optional() });
type Context = { params: Promise<{ slug: string; classId: string }> };
const headers = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: Context) {
  const { slug, classId } = await params;
  const scope = await tenantAccessBySlug(slug, "classes.manage");
  if (!scope) return NextResponse.json({ error: "Không có quyền xem ghi danh" }, { status: 403 });
  const cls = await prisma.tenantClass.findFirst({ where: { id: classId, tenantId: scope.tenant.id }, select: { id: true, teacherMembershipId: true } });
  if (!cls) return NextResponse.json({ error: "Không tìm thấy lớp" }, { status: 404 });
  if (scope.membership.role === "TEACHER" && cls.teacherMembershipId !== scope.membership.id) return NextResponse.json({ error: "Chưa được phân công lớp này" }, { status: 404 });
  const enrollments = await prisma.tenantEnrollment.findMany({ where: { tenantId: scope.tenant.id, classId }, orderBy: { joinedAt: "desc" }, select: { id: true, status: true, joinedAt: true, leftAt: true, leaveReason: true, transferredFromId: true, studentMembershipId: true, student: { select: { inviteEmail: true, user: { select: { name: true } } } } } });
  return NextResponse.json({ enrollments }, { headers });
}

export async function POST(request: Request, { params }: Context) {
  const { slug, classId } = await params;
  const scope = await tenantAccessBySlug(slug, "classes.manage", { write: true });
  if (!scope || !["OWNER", "ADMIN"].includes(scope.membership.role)) return NextResponse.json({ error: "Chỉ Owner hoặc Admin được ghi danh" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Thông tin ghi danh không hợp lệ" }, { status: 400 });
  const input = parsed.data;
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenant.id} FOR UPDATE`;
      const actor = await tx.tenantMembership.findFirst({ where: { id: scope.membership.id, userId: scope.user.id, tenantId: scope.tenant.id, status: "ACTIVE", role: { in: ["OWNER", "ADMIN"] } }, select: { id: true, tenant: { select: { status: true, billingStatus: true } } } });
      if (!actor || actor.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(actor.tenant.billingStatus)) return { error: "FORBIDDEN" } as const;
      const [cls, learner] = await Promise.all([
        tx.tenantClass.findFirst({ where: { id: classId, tenantId: scope.tenant.id }, select: { id: true, status: true } }),
        tx.tenantMembership.findFirst({ where: { id: input.studentMembershipId, tenantId: scope.tenant.id, status: "ACTIVE", role: "STUDENT", userId: { not: null }, user: { enabled: true } }, select: { id: true } }),
      ]);
      if (!cls || cls.status !== "ACTIVE") return { error: "CLASS" } as const;
      if (!learner) return { error: "LEARNER" } as const;
      const active = await tx.tenantEnrollment.findFirst({ where: { tenantId: scope.tenant.id, classId, studentMembershipId: learner.id, status: "ACTIVE" }, select: { id: true } });
      if (active) return { error: "DUPLICATE" } as const;
      if (input.fromEnrollmentId) {
        const previous = await tx.tenantEnrollment.findFirst({ where: { id: input.fromEnrollmentId, tenantId: scope.tenant.id, studentMembershipId: learner.id, status: "ACTIVE", classId: { not: classId } }, select: { id: true } });
        if (!previous) return { error: "TRANSFER" } as const;
        await tx.tenantEnrollment.update({ where: { id: previous.id }, data: { status: "WITHDRAWN", leftAt: new Date(), leaveReason: input.reason || "Chuyển lớp" } });
      }
      const enrollment = await tx.tenantEnrollment.create({ data: { tenantId: scope.tenant.id, classId, studentMembershipId: learner.id, ...(input.fromEnrollmentId ? { transferredFromId: input.fromEnrollmentId } : {}) } });
      await tx.tenantAuditEvent.create({ data: { tenantId: scope.tenant.id, actorId: scope.user.id, action: input.fromEnrollmentId ? "ENROLLMENT_TRANSFERRED" : "ENROLLMENT_CREATED", reason: input.reason || (input.fromEnrollmentId ? "Chuyển lớp" : "Ghi danh học viên"), changes: { enrollmentId: enrollment.id, classId, studentMembershipId: learner.id, fromEnrollmentId: input.fromEnrollmentId ?? null } } });
      return { enrollment };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if ("error" in result && result.error) { const errors: Record<string, string> = { FORBIDDEN: "Quyền ghi danh đã thay đổi", CLASS: "Lớp không còn mở hoặc không thuộc centre", LEARNER: "Học viên không active trong centre", DUPLICATE: "Học viên đã ghi danh lớp này", TRANSFER: "Ghi danh nguồn không hợp lệ để chuyển lớp" }; return NextResponse.json({ error: errors[result.error] }, { status: result.error === "FORBIDDEN" ? 403 : 409 }); }
    return NextResponse.json({ enrollment: result.enrollment }, { status: 201, headers });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) return NextResponse.json({ error: "Ghi danh vừa thay đổi, vui lòng thử lại" }, { status: 409 });
    throw error;
  }
}
