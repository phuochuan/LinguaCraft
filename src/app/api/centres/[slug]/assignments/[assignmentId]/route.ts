import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

type Context = { params: Promise<{ slug: string; assignmentId: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { slug, assignmentId } = await params;
  const scope = await tenantAccessBySlug(slug);
  if (!scope || scope.membership.role === "ACCOUNTANT") return NextResponse.json({ error: "Không có quyền xem bài tập" }, { status: 403 });
  const assignment = await prisma.tenantAssignment.findFirst({
    where: { id: assignmentId, tenantId: scope.tenant.id },
    select: { id: true, tenantId: true, classId: true, title: true, instructions: true, dueAt: true, allowLate: true, maxAttempts: true, publishedAt: true, courseRevisionId: true, class: { select: { name: true, status: true, teacherMembershipId: true } } },
  });
  if (!assignment) return NextResponse.json({ error: "Không tìm thấy bài tập" }, { status: 404 });
  const role = scope.membership.role;
  if (role === "TEACHER" && assignment.class.teacherMembershipId !== scope.membership.id) return NextResponse.json({ error: "Bạn chưa được phân công lớp này" }, { status: 404 });
  const enrollment = role === "STUDENT" ? await prisma.tenantEnrollment.findFirst({ where: { tenantId: scope.tenant.id, classId: assignment.classId, studentMembershipId: scope.membership.id, status: "ACTIVE" }, select: { id: true } }) : null;
  if (role === "STUDENT" && !enrollment) return NextResponse.json({ error: "Bạn chưa được ghi danh vào lớp này" }, { status: 404 });
  const submissions = await prisma.tenantSubmission.findMany({
    where: { tenantId: scope.tenant.id, assignmentId, ...(enrollment ? { enrollmentId: enrollment.id } : {}) },
    orderBy: [{ enrollmentId: "asc" }, { attempt: "desc" }],
    select: { id: true, enrollmentId: true, attempt: true, status: true, textContent: true, isLate: true, submittedAt: true,
      enrollment: { select: { student: { select: { inviteEmail: true, user: { select: { name: true } } } } } },
      gradeRevisions: { orderBy: { revision: "desc" }, select: { id: true, revision: true, score: true, passed: true, feedback: true, reason: true, reassign: true, createdAt: true, grader: { select: { user: { select: { name: true } } } } } },
    },
  });
  return NextResponse.json({ assignment, submissions, role, enrollmentId: enrollment?.id ?? null }, { headers: { "Cache-Control": "private, no-store" } });
}
