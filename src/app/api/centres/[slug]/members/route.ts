import { NextResponse } from "next/server";
import { Prisma, TenantMemberRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const noStore = { "Cache-Control": "private, no-store" };
const inviteSchema = z.object({
  email: z.email().trim().toLowerCase().max(254),
  role: z.enum(["ADMIN", "TEACHER", "STUDENT", "ACCOUNTANT"]),
});
type Context = { params: Promise<{ slug: string }> };
const inviteExpiry = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "members.manage");
  if (!scope) return NextResponse.json({ error: "Không có quyền xem thành viên" }, { status: 403 });
  const members = await prisma.tenantMembership.findMany({
    where: { tenantId: scope.tenant.id }, orderBy: { createdAt: "desc" },
    select: { id: true, inviteEmail: true, role: true, status: true, expiresAt: true, createdAt: true, userId: true, user: { select: { name: true } } },
  });
  return NextResponse.json({ centre: { name: scope.tenant.name, type: scope.tenant.type }, role: scope.membership.role, members }, { headers: noStore });
}

export async function POST(request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "members.manage", { write: true });
  if (!scope) return NextResponse.json({ error: "Không có quyền mời thành viên hoặc centre đang bị hạn chế" }, { status: 403 });
  const parsed = inviteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Email hoặc vai trò không hợp lệ" }, { status: 400 });
  const { email, role } = parsed.data;
  if (scope.tenant.type === "PERSONAL" && role !== "STUDENT") return NextResponse.json({ error: "Personal chỉ có một người dạy là Owner" }, { status: 400 });
  if (scope.membership.role !== "OWNER" && role === "ADMIN") return NextResponse.json({ error: "Chỉ Owner được mời Admin" }, { status: 403 });
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenant.id} FOR UPDATE`;
      const actor = await tx.tenantMembership.findFirst({ where: { id: scope.membership.id, userId: scope.user.id, status: "ACTIVE" }, select: { role: true, tenant: { select: { type: true, status: true, billingStatus: true } } } });
      if (!actor || !["OWNER", "ADMIN"].includes(actor.role) || actor.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(actor.tenant.billingStatus)) return "FORBIDDEN";
      if (actor.tenant.type === "PERSONAL" && role !== "STUDENT") return "PERSONAL";
      if (actor.role !== "OWNER" && role === "ADMIN") return "FORBIDDEN";
      const existing = await tx.tenantMembership.findUnique({ where: { tenantId_inviteEmail: { tenantId: scope.tenant.id, inviteEmail: email } } });
      if (existing && ["ACTIVE", "INVITED", "SUSPENDED"].includes(existing.status)) return "EXISTS";
      const user = await tx.user.findUnique({ where: { email }, select: { id: true, enabled: true } });
      const other = user && await tx.tenantMembership.findFirst({ where: { tenantId: scope.tenant.id, userId: user.id, id: { not: existing?.id } }, select: { id: true } });
      if (other) return "EXISTS";
      const member = existing
        ? await tx.tenantMembership.update({ where: { id: existing.id }, data: { userId: user?.enabled ? user.id : null, role: role as TenantMemberRole, status: "INVITED", expiresAt: inviteExpiry() } })
        : await tx.tenantMembership.create({ data: { tenantId: scope.tenant.id, inviteEmail: email, userId: user?.enabled ? user.id : null, role: role as TenantMemberRole, status: "INVITED", expiresAt: inviteExpiry() } });
      await tx.tenantAuditEvent.create({ data: { tenantId: scope.tenant.id, actorId: scope.user.id, action: "MEMBER_INVITED", reason: "Mời thành viên vào centre", changes: { membershipId: member.id, email, role } } });
      return "CREATED";
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (result === "FORBIDDEN") return NextResponse.json({ error: "Quyền quản lý thành viên đã thay đổi" }, { status: 403 });
    if (result === "PERSONAL") return NextResponse.json({ error: "Personal chỉ có một người dạy là Owner" }, { status: 400 });
    if (result === "EXISTS") return NextResponse.json({ error: "Email đã có lời mời hoặc quan hệ với centre" }, { status: 409 });
    return NextResponse.json({ invited: true, expiresInDays: 7 }, { status: 201, headers: noStore });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) return NextResponse.json({ error: "Lời mời vừa được thay đổi, vui lòng thử lại" }, { status: 409 });
    throw error;
  }
}
