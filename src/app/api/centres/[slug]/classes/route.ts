import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const schema = z.object({ name: z.string().trim().min(2).max(160), description: z.string().trim().max(2000).optional(), scheduleNote: z.string().trim().max(500).optional(), courseId: z.string().min(1), teacherMembershipId: z.string().min(1) });
type Context = { params: Promise<{ slug: string }> };
const headers = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug);
  if (!scope) return NextResponse.json({ error: "Không có quyền truy cập centre" }, { status: 403 });
  if (scope.membership.role === "ACCOUNTANT") return NextResponse.json({ error: "Vai trò không có quyền xem lớp" }, { status: 403 });
  const where: Prisma.TenantClassWhereInput = { tenantId: scope.tenant.id };
  if (scope.membership.role === "TEACHER") where.teacherMembershipId = scope.membership.id;
  if (scope.membership.role === "STUDENT") where.enrollments = { some: { studentMembershipId: scope.membership.id, status: "ACTIVE" } };
  const classes = await prisma.tenantClass.findMany({ where, orderBy: { createdAt: "desc" }, select: { id: true, name: true, description: true, scheduleNote: true, status: true, closedAt: true, createdAt: true, course: { select: { id: true, title: true, languageCode: true } }, teacher: { select: { id: true, user: { select: { name: true } }, inviteEmail: true } }, _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } } });
  return NextResponse.json({ classes, role: scope.membership.role }, { headers });
}

export async function POST(request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "classes.manage", { write: true });
  if (!scope) return NextResponse.json({ error: "Không có quyền tạo lớp hoặc centre đang bị hạn chế" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Thông tin lớp không hợp lệ" }, { status: 400 });
  const input = parsed.data;
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenant.id} FOR UPDATE`;
      const actor = await tx.tenantMembership.findFirst({ where: { id: scope.membership.id, userId: scope.user.id, tenantId: scope.tenant.id, status: "ACTIVE" }, select: { role: true, tenant: { select: { type: true, status: true, billingStatus: true } } } });
      if (!actor || !["OWNER", "ADMIN", "TEACHER"].includes(actor.role) || actor.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(actor.tenant.billingStatus)) return { error: "FORBIDDEN" } as const;
      if (actor.role === "TEACHER" && input.teacherMembershipId !== scope.membership.id) return { error: "FORBIDDEN" } as const;
      const [course, teacher] = await Promise.all([
        tx.tenantCourse.findFirst({ where: { id: input.courseId, tenantId: scope.tenant.id }, select: { id: true, publishedRevisionId: true } }),
        tx.tenantMembership.findFirst({ where: { id: input.teacherMembershipId, tenantId: scope.tenant.id, status: "ACTIVE", role: { in: ["OWNER", "TEACHER"] }, userId: { not: null }, user: { enabled: true } }, select: { id: true, role: true } }),
      ]);
      if (!course) return { error: "COURSE" } as const;
      if (!course.publishedRevisionId) return { error: "UNPUBLISHED" } as const;
      if (!teacher || (actor.tenant.type === "PERSONAL" && teacher.role !== "OWNER")) return { error: "TEACHER" } as const;
      const cls = await tx.tenantClass.create({ data: { tenantId: scope.tenant.id, courseId: course.id, courseRevisionId: course.publishedRevisionId, teacherMembershipId: teacher.id, name: input.name, description: input.description || null, scheduleNote: input.scheduleNote || null } });
      await tx.tenantAuditEvent.create({ data: { tenantId: scope.tenant.id, actorId: scope.user.id, action: "CLASS_CREATED", reason: "Tạo lớp học trong centre", changes: { classId: cls.id, courseId: course.id, teacherMembershipId: teacher.id } } });
      return { cls };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if ("error" in result && result.error) return NextResponse.json({ error: { FORBIDDEN: "Quyền tạo lớp đã thay đổi", COURSE: "Khóa học không thuộc centre này", UNPUBLISHED: "Khóa học cần xuất bản trước khi tạo lớp", TEACHER: "Giáo viên không hợp lệ hoặc không thuộc centre" }[result.error] }, { status: result.error === "FORBIDDEN" ? 403 : 409 });
    return NextResponse.json({ class: result.cls }, { status: 201, headers });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "Dữ liệu vừa thay đổi, vui lòng thử lại" }, { status: 409 });
    throw error;
  }
}
