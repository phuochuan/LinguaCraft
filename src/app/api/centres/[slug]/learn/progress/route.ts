import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const inputSchema = z.object({ enrollmentId: z.string().min(1), lessonId: z.string().min(1) });
const snapshotSchema = z.object({
  chapters: z.array(z.object({ lessons: z.array(z.object({ id: z.string() })) })),
});
type Context = { params: Promise<{ slug: string }> };

export async function POST(request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, undefined, { write: true });
  if (!scope || scope.membership.role !== "STUDENT") {
    return NextResponse.json({ error: "Chỉ học sinh active của centre được cập nhật tiến độ" }, { status: 403 });
  }
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bài học không hợp lệ" }, { status: 400 });

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${scope.tenant.id} FOR UPDATE`;
      const actor = await tx.tenantMembership.findFirst({
        where: { id: scope.membership.id, tenantId: scope.tenant.id, userId: scope.user.id, role: "STUDENT", status: "ACTIVE", user: { enabled: true } },
        select: { id: true, tenant: { select: { status: true, billingStatus: true } } },
      });
      if (!actor || actor.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(actor.tenant.billingStatus)) return { error: "FORBIDDEN" } as const;
      const enrollment = await tx.tenantEnrollment.findFirst({
        where: {
          id: parsed.data.enrollmentId, tenantId: scope.tenant.id,
          studentMembershipId: scope.membership.id, status: "ACTIVE",
          class: { status: "ACTIVE" },
        },
        select: { id: true, classId: true, class: { select: { courseRevision: { select: { snapshot: true } } } } },
      });
      if (!enrollment) return { error: "NOT_FOUND" } as const;
      const snapshot = snapshotSchema.safeParse(enrollment.class.courseRevision?.snapshot);
      if (!snapshot.success || !snapshot.data.chapters.some((chapter) =>
        chapter.lessons.some((lesson) => lesson.id === parsed.data.lessonId))) return { error: "NOT_FOUND" } as const;

      const key = { tenantId_enrollmentId_lessonId: {
        tenantId: scope.tenant.id, enrollmentId: enrollment.id, lessonId: parsed.data.lessonId,
      } };
      const existing = await tx.tenantLessonProgress.findUnique({ where: key, select: { id: true, completedAt: true } });
      if (existing) return existing;
      const progress = await tx.tenantLessonProgress.create({
        data: { tenantId: scope.tenant.id, classId: enrollment.classId, enrollmentId: enrollment.id, lessonId: parsed.data.lessonId },
        select: { id: true, completedAt: true },
      });
      await tx.tenantAuditEvent.create({ data: {
        tenantId: scope.tenant.id, actorId: scope.user.id, action: "LESSON_COMPLETED",
        reason: "Học sinh hoàn thành bài học", changes: {
          classId: enrollment.classId, enrollmentId: enrollment.id, lessonId: parsed.data.lessonId,
        },
      } });
      return progress;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if ("error" in result) return NextResponse.json({ error: result.error === "FORBIDDEN" ? "Quyền học đã thay đổi" : "Không tìm thấy bài học trong lớp đã ghi danh" }, { status: result.error === "FORBIDDEN" ? 403 : 404 });
    return NextResponse.json({ progress: result }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "Tiến độ vừa thay đổi, vui lòng thử lại" }, { status: 409 });
    }
    throw error;
  }
}
