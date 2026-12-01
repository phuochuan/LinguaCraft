import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

type Context = { params: Promise<{ slug: string; assignmentId: string }> };
const schema = z.object({ textContent: z.string().trim().min(1).max(30000) });

export async function POST(request: Request, { params }: Context) {
  const { slug, assignmentId } = await params;
  const scope = await tenantAccessBySlug(slug, "assignments.submit", { write: true });
  if (!scope || scope.membership.role !== "STUDENT") return NextResponse.json({ error: "Chỉ học viên của centre được nộp bài" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Nội dung bài nộp không hợp lệ" }, { status: 400 });
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenant.id} FOR UPDATE`;
      const member = await tx.tenantMembership.findFirst({ where: { id: scope.membership.id, tenantId: scope.tenant.id, userId: scope.user.id, role: "STUDENT", status: "ACTIVE", user: { enabled: true } }, select: { id: true, tenant: { select: { status: true, billingStatus: true } } } });
      if (!member || member.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(member.tenant.billingStatus)) return { error: "FORBIDDEN" } as const;
      const assignment = await tx.tenantAssignment.findFirst({ where: { id: assignmentId, tenantId: scope.tenant.id }, select: { id: true, classId: true, dueAt: true, allowLate: true, maxAttempts: true, class: { select: { status: true } } } });
      if (!assignment || assignment.class.status !== "ACTIVE") return { error: "ASSIGNMENT" } as const;
      const enrollment = await tx.tenantEnrollment.findFirst({ where: { tenantId: scope.tenant.id, classId: assignment.classId, studentMembershipId: scope.membership.id, status: "ACTIVE" }, select: { id: true } });
      if (!enrollment) return { error: "ENROLLMENT" } as const;
      const now = new Date();
      const late = now > assignment.dueAt;
      if (late && !assignment.allowLate) return { error: "LATE" } as const;
      const latest = await tx.tenantSubmission.findFirst({ where: { tenantId: scope.tenant.id, assignmentId, enrollmentId: enrollment.id }, orderBy: { attempt: "desc" }, select: { id: true, attempt: true, status: true, gradeRevisions: { orderBy: { revision: "desc" }, take: 1, select: { reassign: true } } } });
      if (latest && (latest.status !== "GRADED" || !latest.gradeRevisions[0]?.reassign)) return { error: "REASSIGN" } as const;
      const attempt = (latest?.attempt ?? 0) + 1;
      if (attempt > assignment.maxAttempts) return { error: "ATTEMPTS" } as const;
      const submission = await tx.tenantSubmission.create({ data: { tenantId: scope.tenant.id, classId: assignment.classId, assignmentId, enrollmentId: enrollment.id, attempt, textContent: parsed.data.textContent, isLate: late } });
      await tx.tenantAuditEvent.create({ data: { tenantId: scope.tenant.id, actorId: scope.user.id, action: "SUBMISSION_SUBMITTED", reason: "Học viên nộp bài", changes: { assignmentId, submissionId: submission.id, enrollmentId: enrollment.id, attempt, isLate: late } } });
      return { submission };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if ("error" in result && typeof result.error === "string") {
      const errors: Record<string, [number, string]> = { FORBIDDEN: [403, "Quyền nộp bài đã thay đổi"], ASSIGNMENT: [404, "Bài tập hoặc lớp không còn mở"], ENROLLMENT: [403, "Bạn chưa được ghi danh vào lớp này"], LATE: [409, "Đã quá hạn nộp bài"], REASSIGN: [409, "Cần giáo viên giao lại trước khi nộp lần tiếp theo"], ATTEMPTS: [409, "Bạn đã dùng hết số lần nộp"] };
      return NextResponse.json({ error: errors[result.error][1] }, { status: errors[result.error][0] });
    }
    return NextResponse.json(result, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) return NextResponse.json({ error: "Bài nộp vừa được cập nhật, vui lòng tải lại" }, { status: 409 });
    throw error;
  }
}
