import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

type Context = { params: Promise<{ slug: string }> };
const headers = { "Cache-Control": "private, no-store" };
const createSchema = z.object({
  classId: z.string().min(1), title: z.string().trim().min(2).max(160),
  instructions: z.string().trim().min(2).max(10000),
  dueAt: z.coerce.date(), allowLate: z.boolean(), maxAttempts: z.number().int().min(1).max(10),
});

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug);
  if (!scope || scope.membership.role === "ACCOUNTANT") return NextResponse.json({ error: "Không có quyền xem bài tập" }, { status: 403 });
  const role = scope.membership.role;
  const where: Prisma.TenantAssignmentWhereInput = { tenantId: scope.tenant.id };
  if (role === "TEACHER") where.class = { teacherMembershipId: scope.membership.id };
  if (role === "STUDENT") where.class = { enrollments: { some: { studentMembershipId: scope.membership.id, status: "ACTIVE" } } };
  const [assignments, classes] = await Promise.all([
    prisma.tenantAssignment.findMany({ where, orderBy: { publishedAt: "desc" }, select: {
      id: true, title: true, instructions: true, dueAt: true, allowLate: true, maxAttempts: true, publishedAt: true,
      classId: true, class: { select: { name: true, status: true } },
      _count: { select: { submissions: true } },
      ...(role === "STUDENT" ? { submissions: { where: { enrollment: { studentMembershipId: scope.membership.id, status: "ACTIVE" as const } }, orderBy: { attempt: "desc" as const }, select: { id: true, attempt: true, status: true, isLate: true, submittedAt: true, gradeRevisions: { orderBy: { revision: "desc" as const }, take: 1, select: { score: true, passed: true, feedback: true, reassign: true } } } } } : {}),
    } }),
    role === "STUDENT" ? Promise.resolve([]) : prisma.tenantClass.findMany({ where: { tenantId: scope.tenant.id, status: "ACTIVE", ...(role === "TEACHER" ? { teacherMembershipId: scope.membership.id } : {}) }, select: { id: true, name: true, courseRevisionId: true }, orderBy: { name: "asc" } }),
  ]);
  return NextResponse.json({ assignments, classes, role }, { headers });
}

export async function POST(request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "assignments.manage", { write: true });
  if (!scope) return NextResponse.json({ error: "Không có quyền giao bài hoặc centre đang bị hạn chế" }, { status: 403 });
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Thông tin bài tập không hợp lệ" }, { status: 400 });
  const input = parsed.data;
  if (input.dueAt <= new Date()) return NextResponse.json({ error: "Hạn nộp cần ở tương lai" }, { status: 400 });
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenant.id} FOR UPDATE`;
      const actor = await tx.tenantMembership.findFirst({ where: { id: scope.membership.id, tenantId: scope.tenant.id, userId: scope.user.id, status: "ACTIVE" }, select: { role: true, tenant: { select: { type: true, status: true, billingStatus: true } } } });
      if (!actor || !["OWNER", "ADMIN", "TEACHER"].includes(actor.role) || actor.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(actor.tenant.billingStatus) || (actor.tenant.type === "PERSONAL" && actor.role !== "OWNER")) return { error: "FORBIDDEN" } as const;
      const cls = await tx.tenantClass.findFirst({ where: { id: input.classId, tenantId: scope.tenant.id, status: "ACTIVE" }, select: { id: true, courseId: true, courseRevisionId: true, teacherMembershipId: true } });
      if (!cls || !cls.courseRevisionId) return { error: "CLASS" } as const;
      if (actor.role === "TEACHER" && cls.teacherMembershipId !== scope.membership.id) return { error: "FORBIDDEN" } as const;
      const assignment = await tx.tenantAssignment.create({ data: { tenantId: scope.tenant.id, classId: cls.id, courseId: cls.courseId, courseRevisionId: cls.courseRevisionId, createdByMembershipId: scope.membership.id, title: input.title, instructions: input.instructions, dueAt: input.dueAt, allowLate: input.allowLate, maxAttempts: input.maxAttempts } });
      await tx.tenantAuditEvent.create({ data: { tenantId: scope.tenant.id, actorId: scope.user.id, action: "ASSIGNMENT_PUBLISHED", reason: "Giao bài cho lớp", changes: { assignmentId: assignment.id, classId: cls.id, courseRevisionId: cls.courseRevisionId } } });
      return { assignment };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if ("error" in result) return NextResponse.json({ error: result.error === "CLASS" ? "Lớp không mở hoặc chưa có khóa học đã xuất bản" : "Quyền giao bài đã thay đổi" }, { status: result.error === "CLASS" ? 409 : 403 });
    return NextResponse.json(result, { status: 201, headers });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return NextResponse.json({ error: "Dữ liệu vừa thay đổi, vui lòng thử lại" }, { status: 409 });
    throw error;
  }
}
