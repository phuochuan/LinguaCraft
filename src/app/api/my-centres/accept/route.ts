import { NextResponse } from "next/server";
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
  let result: "NOT_FOUND" | "INACTIVE" | "CONFLICT" | "ACCEPTED";
  try {
    result = await prisma.$transaction(async (tx) => {
      const invitation = await tx.tenantMembership.findFirst({
        where: {
          tenantId: parsed.data.tenantId,
          role: "OWNER",
          status: "INVITED",
          inviteEmail: email,
          OR: [{ userId: null }, { userId: user.id }],
        },
        select: { id: true, tenant: { select: { status: true, billingStatus: true } } },
      });
      if (!invitation) return "NOT_FOUND";
      if (invitation.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(invitation.tenant.billingStatus)) {
        return "INACTIVE";
      }
      const anotherMembership = await tx.tenantMembership.findFirst({
        where: { tenantId: parsed.data.tenantId, userId: user.id, id: { not: invitation.id } },
        select: { id: true },
      });
      if (anotherMembership) return "CONFLICT";
      const updated = await tx.tenantMembership.updateMany({
        where: {
          id: invitation.id,
          status: "INVITED",
          inviteEmail: email,
          OR: [{ userId: null }, { userId: user.id }],
        },
        data: { userId: user.id, status: "ACTIVE" },
      });
      if (updated.count !== 1) return "CONFLICT";
      await tx.tenantAuditEvent.create({
        data: {
          tenantId: parsed.data.tenantId,
          actorId: user.id,
          action: "OWNER_INVITATION_ACCEPTED",
          reason: "Owner chấp nhận lời mời bằng tài khoản cùng email",
          changes: { membershipId: invitation.id, status: { from: "INVITED", to: "ACTIVE" } },
        },
      });
      return "ACCEPTED";
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Tài khoản đã có quan hệ khác với centre này" }, { status: 409 });
    }
    throw error;
  }
  if (result === "NOT_FOUND") return NextResponse.json({ error: "Không tìm thấy lời mời hợp lệ" }, { status: 404 });
  if (result === "INACTIVE") return NextResponse.json({ error: "Centre đang tạm dừng hoặc hợp đồng bị hạn chế" }, { status: 409 });
  if (result === "CONFLICT") return NextResponse.json({ error: "Tài khoản đã có quan hệ khác với centre này" }, { status: 409 });
  return NextResponse.json({ accepted: true }, { headers: { "Cache-Control": "private, no-store" } });
}
