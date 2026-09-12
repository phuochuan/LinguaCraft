import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isClassActive } from "@/lib/class-active";
import { randomUUID } from "node:crypto";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true } });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;
  const cls = await prisma.class.findUnique({ where: { id: classId }, select: { courseId: true } });
  if (!cls) return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  const links = await prisma.$queryRaw<Array<{ courseId: string }>>`
    SELECT "courseId" FROM "class_supplementary_courses"
    WHERE "classId" = ${classId} ORDER BY "createdAt" ASC
  `;
  const linkedIds = links.map((link) => link.courseId);
  const linkedCourses = await prisma.course.findMany({
    where: { id: { in: linkedIds } },
    select: {
      id: true, title: true, description: true, hskLevel: true,
      thumbnail: true, isPublished: true,
      _count: { select: { chapters: true } },
      chapters: { select: { _count: { select: { lessons: true } } } },
    },
  });
  const byId = new Map(linkedCourses.map((course) => [course.id, course]));
  const courses = linkedIds.flatMap((id) => byId.get(id) ? [byId.get(id)!] : []).map((course) => ({
    ...course,
    totalChapters: course._count.chapters,
    totalLessons: course.chapters.reduce((total, chapter) => total + chapter._count.lessons, 0),
    _count: undefined,
    chapters: undefined,
  }));
  return NextResponse.json({ courses, primaryCourseId: cls.courseId });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;
  const { courseId } = await req.json();
  if (!courseId) return NextResponse.json({ error: "Vui lòng chọn khoá học" }, { status: 400 });
  if (!(await isClassActive(classId))) {
    return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  }

  const [cls, course] = await Promise.all([
    prisma.class.findUnique({ where: { id: classId }, select: { courseId: true } }),
    prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }),
  ]);
  if (!cls || !course) return NextResponse.json({ error: "Khoá học không tồn tại" }, { status: 400 });
  if (cls.courseId === courseId) {
    return NextResponse.json({ error: "Đây đã là khoá học chính của lớp" }, { status: 400 });
  }

  await prisma.$executeRaw`
    INSERT INTO "class_supplementary_courses" ("id", "classId", "courseId", "createdAt")
    VALUES (${randomUUID()}, ${classId}, ${courseId}, NOW())
    ON CONFLICT ("classId", "courseId") DO NOTHING
  `;
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;
  const { courseId } = await req.json();
  if (!courseId) return NextResponse.json({ error: "Thiếu courseId" }, { status: 400 });
  if (!(await isClassActive(classId))) {
    return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  }

  const lessonIds = (await prisma.lesson.findMany({
    where: { chapter: { courseId } },
    select: { id: true },
  })).map((lesson) => lesson.id);

  const deleted = await prisma.$transaction(async (tx) => {
    if (lessonIds.length > 0) {
      await tx.classLesson.deleteMany({ where: { classId, lessonId: { in: lessonIds } } });
    }
    return tx.$executeRaw`
      DELETE FROM "class_supplementary_courses"
      WHERE "classId" = ${classId} AND "courseId" = ${courseId}
    `;
  });

  if (deleted === 0) {
    return NextResponse.json({ error: "Khoá học chưa được thêm vào lớp" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
