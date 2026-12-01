import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("change_role"), role: z.enum(["ADMIN", "TEACHER", "STUDENT", "ACCOUNTANT"]) }),
  z.object({ action: z.enum(["suspend", "activate", "remove", "revoke", "resend", "transfer_owner"]) }),
]);
type Context = { params: Promise<{ slug: string; memberId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const { slug, memberId } = await params;
  const scope = await tenantAccessBySlug(slug, "members.manage", { write: true });
  if (!scope) return NextResponse.json({ error: "Không có quyền quản lý thành viên hoặc centre đang bị hạn chế" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Thao tác không hợp lệ" }, { status: 400 });
  const action = parsed.data.action;
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenant.id} FOR UPDATE`;
      const actor = await tx.tenantMembership.findFirst({ where: { id: scope.membership.id, userId: scope.user.id, status: "ACTIVE" }, select: { role: true, tenant: { select: { type: true, status: true, billingStatus: true } } } });
      if (!actor || !["OWNER", "ADMIN"].includes(actor.role) || actor.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(actor.tenant.billingStatus)) return "FORBIDDEN";
      const member = await tx.tenantMembership.findFirst({ where: { id: memberId, tenantId: scope.tenant.id }, select: { id: true, role: true, status: true, userId: true, inviteEmail: true, user: { select: { name: true } } } });
      if (!member) return "NOT_FOUND";
      if (member.id === scope.membership.id && action !== "transfer_owner") return "SELF";
      if (actor.role !== "OWNER" && ["OWNER", "ADMIN"].includes(member.role)) return "FORBIDDEN";
      if (member.role === "TEACHER" && (action === "suspend" || action === "remove" || (action === "change_role" && parsed.data.role !== "TEACHER"))) {
        const activeClass = await tx.tenantClass.findFirst({ where: { tenantId: scope.tenant.id, teacherMembershipId: member.id, status: "ACTIVE" }, select: { id: true } });
        if (activeClass) return "ASSIGNED_CLASS";
      }
      if (member.role === "STUDENT" && action === "change_role" && parsed.data.role !== "STUDENT") {
        const activeEnrollment = await tx.tenantEnrollment.findFirst({ where: { tenantId: scope.tenant.id, studentMembershipId: member.id, status: "ACTIVE" }, select: { id: true } });
        if (activeEnrollment) return "ENROLLED_STUDENT";
      }
      if (action === "transfer_owner") {
        if (actor.role !== "OWNER" || member.id === scope.membership.id || member.status !== "ACTIVE" || !member.userId) return "INVALID";
        if (actor.tenant.type === "PERSONAL" && member.role !== "STUDENT") return "PERSONAL";
        if (member.role === "STUDENT") {
          const activeEnrollment = await tx.tenantEnrollment.findFirst({ where: { tenantId: scope.tenant.id, studentMembershipId: member.id, status: "ACTIVE" }, select: { id: true } });
          if (activeEnrollment) return "ENROLLED_STUDENT";
        }
        await tx.tenantMembership.update({ where: { id: scope.membership.id }, data: { status: "REMOVED" } });
        await tx.tenantMembership.update({ where: { id: member.id }, data: { role: "OWNER" } });
        await tx.tenantClass.updateMany({ where: { tenantId: scope.tenant.id, teacherMembershipId: scope.membership.id, status: "ACTIVE" }, data: { teacherMembershipId: member.id } });
        await tx.tenant.update({ where: { id: scope.tenant.id }, data: { ownerEmail: member.inviteEmail, ownerName: member.user?.name ?? member.inviteEmail } });
      } else if (action === "change_role") {
        if (member.role === "OWNER" || member.status !== "ACTIVE") return "INVALID";
        if (actor.tenant.type === "PERSONAL" && parsed.data.role !== "STUDENT") return "PERSONAL";
        if (actor.role !== "OWNER" && parsed.data.role === "ADMIN") return "FORBIDDEN";
        await tx.tenantMembership.update({ where: { id: member.id }, data: { role: parsed.data.role } });
      } else if (action === "suspend" || action === "activate") {
        if (member.role === "OWNER" || (action === "suspend" && member.status !== "ACTIVE") || (action === "activate" && member.status !== "SUSPENDED")) return "INVALID";
        if (action === "activate" && actor.tenant.type === "PERSONAL" && member.role !== "STUDENT") return "PERSONAL";
        await tx.tenantMembership.update({ where: { id: member.id }, data: { status: action === "suspend" ? "SUSPENDED" : "ACTIVE" } });
      } else if (action === "remove") {
        if (member.role === "OWNER" || !["ACTIVE", "SUSPENDED"].includes(member.status)) return "INVALID";
        await tx.tenantMembership.update({ where: { id: member.id }, data: { status: "REMOVED" } });
        if (member.role === "STUDENT") await tx.tenantEnrollment.updateMany({ where: { tenantId: scope.tenant.id, studentMembershipId: member.id, status: "ACTIVE" }, data: { status: "WITHDRAWN", leftAt: new Date(), leaveReason: "Rời centre" } });
      } else if (action === "revoke") {
        if (member.role === "OWNER" || member.status !== "INVITED") return "INVALID";
        await tx.tenantMembership.update({ where: { id: member.id }, data: { status: "REVOKED" } });
      } else if (action === "resend") {
        if (member.role === "OWNER" || !["EXPIRED", "REVOKED", "REMOVED"].includes(member.status)) return "INVALID";
        if (actor.tenant.type === "PERSONAL" && member.role !== "STUDENT") return "PERSONAL";
        await tx.tenantMembership.update({ where: { id: member.id }, data: { status: "INVITED", expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } });
      }
      await tx.tenantAuditEvent.create({ data: { tenantId: scope.tenant.id, actorId: scope.user.id, action: `MEMBER_${action.toUpperCase()}`, reason: "Thay đổi quyền hoặc trạng thái thành viên", changes: { membershipId: member.id, role: member.role, status: member.status, ...(action === "change_role" ? { nextRole: parsed.data.role } : {}) } } });
      return "UPDATED";
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const errors: Record<string, [number, string]> = { FORBIDDEN: [403, "Quyền quản lý thành viên đã thay đổi"], NOT_FOUND: [404, "Không tìm thấy thành viên trong centre"], SELF: [409, "Không thể tự khóa hoặc rời centre. Hãy chuyển Owner trước."], INVALID: [409, "Thao tác không phù hợp với trạng thái thành viên"], PERSONAL: [409, "Personal chỉ có một người dạy là Owner"], ASSIGNED_CLASS: [409, "Hãy phân công lại lớp đang mở trước khi gỡ giáo viên"], ENROLLED_STUDENT: [409, "Hãy kết thúc ghi danh trước khi đổi vai trò học viên"] };
    if (result !== "UPDATED") return NextResponse.json({ error: errors[result][1] }, { status: errors[result][0] });
    return NextResponse.json({ updated: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "Dữ liệu vừa thay đổi, vui lòng thử lại" }, { status: 409 });
    throw error;
  }
}
