import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

type Context = { params: Promise<{ slug: string; assignmentId: string; submissionId: string }> };
const schema = z.object({
  score: z.number().min(0).max(10), passed: z.boolean(),
  feedback: z.string().trim().max(5000).optional().default(""),
  reason: z.string().trim().max(500).optional().default(""),
  reassign: z.boolean().default(false),
});

export async function POST(request: Request, { params }: Context) {
  const { slug, assignmentId, submissionId } = await params;
  const scope = await tenantAccessBySlug(slug, "assignments.manage", { write: true });
  if (!scope) return NextResponse.json({ error: "Không có quyền chấm bài" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Điểm hoặc phản hồi không hợp lệ" }, { status: 400 });
  const input = parsed.data;
  if (Math.abs(Math.round(input.score * 100) - input.score * 100) > 1e-8) return NextResponse.json({ error: "Điểm tối đa hai chữ số thập phân" }, { status: 400 });
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenant.id} FOR UPDATE`;
      const actor = await tx.tenantMembership.findFirst({ where: { id: scope.membership.id, tenantId: scope.tenant.id, userId: scope.user.id, status: "ACTIVE" }, select: { role: true, tenant: { select: { type: true, status: true, billingStatus: true } } } });
      if (!actor || !["OWNER", "ADMIN", "TEACHER"].includes(actor.role) || actor.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(actor.tenant.billingStatus) || (actor.tenant.type === "PERSONAL" && actor.role !== "OWNER")) return { error: "FORBIDDEN" } as const;
      const assignment = await tx.tenantAssignment.findFirst({ where: { id: assignmentId, tenantId: scope.tenant.id }, select: { id: true, classId: true, maxAttempts: true, class: { select: { teacherMembershipId: true } } } });
      if (!assignment) return { error: "ASSIGNMENT" } as const;
      if (actor.role === "TEACHER" && assignment.class.teacherMembershipId !== scope.membership.id) return { error: "FORBIDDEN" } as const;
      const submission = await tx.tenantSubmission.findFirst({ where: { id: submissionId, tenantId: scope.tenant.id, classId: assignment.classId, assignmentId, enrollment: { classId: assignment.classId, tenantId: scope.tenant.id } }, select: { id: true, attempt: true, status: true } });
      if (!submission) return { error: "SUBMISSION" } as const;
      const latest = await tx.tenantGradeRevision.findFirst({ where: { tenantId: scope.tenant.id, assignmentId, submissionId }, orderBy: { revision: "desc" }, select: { revision: true } });
      if (latest && input.reason.length < 2) return { error: "REASON" } as const;
      if (input.reassign && submission.attempt >= assignment.maxAttempts) return { error: "ATTEMPTS" } as const;
      const grade = await tx.tenantGradeRevision.create({ data: { tenantId: scope.tenant.id, assignmentId, submissionId, gradedByMembershipId: scope.membership.id, revision: (latest?.revision ?? 0) + 1, score: new Prisma.Decimal(input.score), passed: input.passed, feedback: input.feedback || null, reason: input.reason || null, reassign: input.reassign } });
      if (submission.status !== "GRADED") await tx.tenantSubmission.update({ where: { id: submission.id }, data: { status: "GRADED" } });
      await tx.tenantAuditEvent.create({ data: { tenantId: scope.tenant.id, actorId: scope.user.id, action: latest ? "GRADE_REVISED" : "GRADE_PUBLISHED", reason: input.reason || "Chấm bài", changes: { assignmentId, submissionId, gradeId: grade.id, revision: grade.revision, score: input.score, passed: input.passed, reassign: input.reassign } } });
      return { grade };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if ("error" in result && typeof result.error === "string") {
      const errors: Record<string, [number, string]> = { FORBIDDEN: [403, "Quyền chấm bài đã thay đổi hoặc bạn chưa được giao lớp"], ASSIGNMENT: [404, "Không tìm thấy bài tập trong centre"], SUBMISSION: [404, "Bài nộp không thuộc bài tập hoặc lớp này"], REASON: [400, "Cần ghi lý do khi sửa điểm đã công bố"], ATTEMPTS: [409, "Đã hết lượt nộp nên không thể giao lại"] };
      return NextResponse.json({ error: errors[result.error][1] }, { status: errors[result.error][0] });
    }
    return NextResponse.json(result, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) return NextResponse.json({ error: "Điểm vừa được thay đổi, vui lòng tải lại" }, { status: 409 });
    throw error;
  }
}
