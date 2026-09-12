// src/app/api/lessons/[lessonId]/progress/route.ts
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { buildLessonStatusMap } from "@/lib/course-access";
import { getActiveClassIds } from "@/lib/class-active";
import { getCourseClassIds } from "@/lib/class-course-access";

export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ lessonId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { lessonId } = await params;

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const userId = dbUser.id;

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId, isPublished: true },
    select: {
      id: true,
      chapter: {
        select: {
          course: {
            select: {
              id: true,
              isPublished: true,
              chapters: {
                orderBy: { sortOrder: "asc" },
                include: {
                  lessons: {
                    where: { isPublished: true },
                    orderBy: { sortOrder: "asc" },
                    select: { id: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!lesson || !lesson.chapter.course.isPublished) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }

  const orderedLessons = lesson.chapter.course.chapters.flatMap((chapter) => chapter.lessons);
  const allLessonIds = orderedLessons.map((item) => item.id);
  const allCourseClassIds = await getCourseClassIds(lesson.chapter.course.id);
  const courseClassIds = await getActiveClassIds(allCourseClassIds);
  const memberClassIds = courseClassIds.length > 0
    ? (await prisma.classMember.findMany({
        where: { userId, classId: { in: courseClassIds } },
        select: { classId: true },
      })).map((membership) => membership.classId)
    : [];

  if (allCourseClassIds.length > 0 && memberClassIds.length === 0) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const taughtLessonIds = new Set<string>();
  if (memberClassIds.length > 0) {
    const taught = await prisma.classLesson.findMany({
      where: {
        classId: { in: memberClassIds },
        completedAt: { not: null },
        lessonId: { in: allLessonIds },
      },
      select: { lessonId: true },
    });
    taught.forEach((item) => taughtLessonIds.add(item.lessonId));
  }

  const progressList = await prisma.lessonProgress.findMany({
    where: { userId, lessonId: { in: allLessonIds } },
    select: { lessonId: true, completed: true },
  });
  const progressMap = new Map(progressList.map((item) => [item.lessonId, item]));
  const statusMap = buildLessonStatusMap(
    orderedLessons,
    progressMap,
    memberClassIds.length > 0 ? taughtLessonIds : undefined
  );

  if (statusMap.get(lessonId) === "locked") {
    return NextResponse.json({ error: "Lesson is locked" }, { status: 403 });
  }

  await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId, lessonId } },
    create: { userId, lessonId, completed: false, lastViewedAt: new Date() },
    update: { lastViewedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
