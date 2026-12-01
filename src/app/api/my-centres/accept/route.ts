import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { authenticatedUser } from "@/lib/tenant-access";

const schema = z.object({ tenantId: z.string().min(1).max(100) });

export async function POST(request: Request) {
  const user = await authenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Centre không hợp lệ" }, { status: 400 });
  const email = user.email.trim().toLowerCase();
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${parsed.data.tenantId} FOR UPDATE`;
      const invitation = await tx.tenantMembership.findFirst({
        where: { tenantId: parsed.data.tenantId, status: "INVITED", inviteEmail: email, OR: [{ userId: null }, { userId: user.id }] },
        select: { id: true, role: true, expiresAt: true, tenant: { select: { type: true, status: true, billingStatus: true } } },
      });
      if (!invitation) return "NOT_FOUND";
      if (invitation.expiresAt && invitation.expiresAt <= new Date()) {
        await tx.tenantMembership.updateMany({ where: { id: invitation.id, status: "INVITED" }, data: { status: "EXPIRED" } });
        return "EXPIRED";
      }
      if (invitation.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(invitation.tenant.billingStatus)) return "INACTIVE";
      if (invitation.tenant.type === "PERSONAL" && !["OWNER", "STUDENT"].includes(invitation.role)) return "PERSONAL";
      if (invitation.role === "OWNER") {
        const owner = await tx.tenantMembership.findFirst({ where: { tenantId: parsed.data.tenantId, role: "OWNER", status: "ACTIVE" }, select: { id: true } });
        if (owner) return "CONFLICT";
      }
      const another = await tx.tenantMembership.findFirst({ where: { tenantId: parsed.data.tenantId, userId: user.id, id: { not: invitation.id } }, select: { id: true } });
      if (another) return "CONFLICT";
      const updated = await tx.tenantMembership.updateMany({ where: { id: invitation.id, status: "INVITED", inviteEmail: email, OR: [{ userId: null }, { userId: user.id }] }, data: { userId: user.id, status: "ACTIVE" } });
      if (updated.count !== 1) return "CONFLICT";
      await tx.tenantAuditEvent.create({ data: { tenantId: parsed.data.tenantId, actorId: user.id, action: "MEMBER_INVITATION_ACCEPTED", reason: "Thành viên chấp nhận lời mời bằng tài khoản cùng email", changes: { membershipId: invitation.id, role: invitation.role } } });
      return "ACCEPTED";
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const errors: Record<string, [number, string]> = { NOT_FOUND: [404, "Không tìm thấy lời mời hợp lệ"], EXPIRED: [410, "Lời mời đã hết hạn. Hãy yêu cầu centre gửi lại."], INACTIVE: [409, "Centre đang tạm dừng hoặc hợp đồng bị hạn chế"], PERSONAL: [409, "Personal chỉ có một người dạy là Owner"], CONFLICT: [409, "Tài khoản đã có quan hệ khác với centre này"] };
    if (result !== "ACCEPTED") return NextResponse.json({ error: errors[result][1] }, { status: errors[result][0] });
    return NextResponse.json({ accepted: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) return NextResponse.json({ error: "Lời mời vừa được thay đổi, vui lòng thử lại" }, { status: 409 });
    throw error;
  }
}
