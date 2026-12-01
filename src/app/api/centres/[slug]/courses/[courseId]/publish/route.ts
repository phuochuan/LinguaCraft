import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

type Context = { params: Promise<{ slug: string; courseId: string }> };
const noStore = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: Context) {
  const { slug, courseId } = await params;
  const scope = await tenantAccessBySlug(slug, "courses.manage");
  if (!scope) return NextResponse.json({ error: "Không có quyền truy cập centre" }, { status: 404 });
  const course = await prisma.tenantCourse.findFirst({
    where: { id: courseId, tenantId: scope.tenant.id },
    select: { id: true, publishedRevisionId: true },
  });
  if (!course) return NextResponse.json({ error: "Không tìm thấy khóa học" }, { status: 404 });
  const revisions = await prisma.tenantCourseRevision.findMany({
    where: { tenantId: scope.tenant.id, courseId },
    orderBy: { version: "desc" },
    select: { id: true, version: true, publishedAt: true, publishedBy: { select: { name: true } } },
  });
  return NextResponse.json({ publishedRevisionId: course.publishedRevisionId, revisions }, { headers: noStore });
}

export async function POST(_request: Request, { params }: Context) {
  const { slug, courseId } = await params;
  const scope = await tenantAccessBySlug(slug, "courses.manage", { write: true });
  if (!scope) return NextResponse.json({ error: "Không có quyền xuất bản trong centre" }, { status: 404 });
  if (!scope.tenant.teachingLanguages.length) {
    return NextResponse.json({ error: "Centre chưa cấu hình ngôn ngữ giảng dạy" }, { status: 409 });
  }

  try {
    const revision = await prisma.$transaction(async (tx) => {
      const course = await tx.tenantCourse.findFirst({
        where: { id: courseId, tenantId: scope.tenant.id },
        include: { chapters: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { lessons: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] } } } },
      });
      if (!course) throw new PublishError(404, "Không tìm thấy khóa học");
      if (!scope.tenant.teachingLanguages.includes(course.languageCode)) throw new PublishError(409, "Ngôn ngữ khóa học không còn được centre hỗ trợ");
      if (!course.chapters.length || course.chapters.some((chapter) => !chapter.lessons.length)) {
        throw new PublishError(409, "Cần ít nhất một chương và mỗi chương phải có bài học trước khi xuất bản");
      }
      const latest = await tx.tenantCourseRevision.findFirst({
        where: { tenantId: scope.tenant.id, courseId }, orderBy: { version: "desc" }, select: { version: true },
      });
      const snapshot = {
        title: course.title, description: course.description, languageCode: course.languageCode, levelLabel: course.levelLabel,
        chapters: course.chapters.map((chapter) => ({
          id: chapter.id, title: chapter.title, sortOrder: chapter.sortOrder,
          lessons: chapter.lessons.map((lesson) => ({
            id: lesson.id, title: lesson.title, body: lesson.body, durationMins: lesson.durationMins,
            required: lesson.required, sortOrder: lesson.sortOrder,
          })),
        })),
      };
      const created = await tx.tenantCourseRevision.create({
        data: { tenantId: scope.tenant.id, courseId, version: (latest?.version ?? 0) + 1, snapshot, publishedById: scope.user.id },
        select: { id: true, version: true, publishedAt: true },
      });
      await tx.tenantCourse.update({ where: { id: courseId, tenantId: scope.tenant.id }, data: { publishedRevisionId: created.id } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ revision }, { status: 201, headers: noStore });
  } catch (error) {
    if (error instanceof PublishError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) {
      return NextResponse.json({ error: "Khóa học vừa được cập nhật. Hãy thử xuất bản lại." }, { status: 409 });
    }
    throw error;
  }
}

class PublishError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
