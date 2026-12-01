import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("edit"), name: z.string().trim().min(2).max(160), description: z.string().trim().max(2000).optional(), scheduleNote: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal("assign_teacher"), teacherMembershipId: z.string().min(1) }),
  z.object({ action: z.enum(["close", "reopen"]) }),
]);
type Context = { params: Promise<{ slug: string; classId: string }> };
const headers = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: Context) {
  const { slug, classId } = await params;
  const scope = await tenantAccessBySlug(slug);
  if (!scope || scope.membership.role === "ACCOUNTANT") return NextResponse.json({ error: "Không có quyền xem lớp" }, { status: 403 });
  const cls = await prisma.tenantClass.findFirst({ where: { id: classId, tenantId: scope.tenant.id }, select: { id: true, name: true, description: true, scheduleNote: true, status: true, closedAt: true, courseId: true, courseRevisionId: true, teacherMembershipId: true, course: { select: { title: true, languageCode: true } }, teacher: { select: { inviteEmail: true, user: { select: { name: true } } } }, enrollments: { where: { status: "ACTIVE" }, select: { studentMembershipId: true } } } });
  if (!cls) return NextResponse.json({ error: "Không tìm thấy lớp" }, { status: 404 });
  const manager = ["OWNER", "ADMIN"].includes(scope.membership.role);
  const assignedTeacher = scope.membership.role === "TEACHER" && cls.teacherMembershipId === scope.membership.id;
  const enrolled = scope.membership.role === "STUDENT" && cls.enrollments.some((enrollment) => enrollment.studentMembershipId === scope.membership.id);
  if (!manager && !assignedTeacher && !enrolled) return NextResponse.json({ error: "Lớp không thuộc phạm vi được giao" }, { status: 404 });
  const { enrollments: _enrollments, ...view } = cls;
  void _enrollments;
  return NextResponse.json({ class: view, role: scope.membership.role }, { headers });
}

export async function PATCH(request: Request, { params }: Context) {
  const { slug, classId } = await params;
  const scope = await tenantAccessBySlug(slug, "classes.manage", { write: true });
  if (!scope) return NextResponse.json({ error: "Không có quyền sửa lớp hoặc centre đang bị hạn chế" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Thao tác không hợp lệ" }, { status: 400 });
  const input = parsed.data;
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenant.id} FOR UPDATE`;
      const actor = await tx.tenantMembership.findFirst({ where: { id: scope.membership.id, userId: scope.user.id, tenantId: scope.tenant.id, status: "ACTIVE" }, select: { role: true, tenant: { select: { type: true, status: true, billingStatus: true } } } });
      if (!actor || !["OWNER", "ADMIN", "TEACHER"].includes(actor.role) || actor.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(actor.tenant.billingStatus)) return "FORBIDDEN";
      const cls = await tx.tenantClass.findFirst({ where: { id: classId, tenantId: scope.tenant.id }, select: { id: true, status: true, teacherMembershipId: true } });
      if (!cls) return "NOT_FOUND";
      const manager = ["OWNER", "ADMIN"].includes(actor.role);
      if (!manager && cls.teacherMembershipId !== scope.membership.id) return "FORBIDDEN";
      if (input.action !== "edit" && !manager) return "FORBIDDEN";
      if (input.action === "edit") {
        await tx.tenantClass.update({ where: { id: cls.id }, data: { name: input.name, description: input.description || null, scheduleNote: input.scheduleNote || null } });
      } else if (input.action === "assign_teacher") {
        const teacher = await tx.tenantMembership.findFirst({ where: { id: input.teacherMembershipId, tenantId: scope.tenant.id, status: "ACTIVE", role: { in: ["OWNER", "TEACHER"] }, userId: { not: null }, user: { enabled: true } }, select: { id: true, role: true } });
        if (!teacher || (actor.tenant.type === "PERSONAL" && teacher.role !== "OWNER")) return "TEACHER";
        await tx.tenantClass.update({ where: { id: cls.id }, data: { teacherMembershipId: teacher.id } });
      } else if (input.action === "close") {
        if (cls.status !== "ACTIVE") return "STATE";
        await tx.tenantClass.update({ where: { id: cls.id }, data: { status: "CLOSED", closedAt: new Date() } });
      } else {
        if (cls.status !== "CLOSED") return "STATE";
        // Active-class quota is a separate entitlement gate; no silent deletion on reopen.
        await tx.tenantClass.update({ where: { id: cls.id }, data: { status: "ACTIVE", closedAt: null } });
      }
      await tx.tenantAuditEvent.create({ data: { tenantId: scope.tenant.id, actorId: scope.user.id, action: `CLASS_${input.action.toUpperCase()}`, reason: "Thay đổi lớp học trong centre", changes: { classId: cls.id, ...(input.action === "assign_teacher" ? { teacherMembershipId: input.teacherMembershipId } : {}) } } });
      return "UPDATED";
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const errors: Record<string, [number, string]> = { FORBIDDEN: [403, "Lớp không thuộc phạm vi được giao"], NOT_FOUND: [404, "Không tìm thấy lớp trong centre"], TEACHER: [409, "Giáo viên không hợp lệ hoặc không thuộc centre"], STATE: [409, "Trạng thái lớp vừa thay đổi"] };
    if (result !== "UPDATED") return NextResponse.json({ error: errors[result][1] }, { status: errors[result][0] });
    return NextResponse.json({ updated: true }, { headers });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "Dữ liệu vừa thay đổi, vui lòng thử lại" }, { status: 409 });
    throw error;
  }
}
