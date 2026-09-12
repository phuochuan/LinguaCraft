// src/app/api/courses/route.ts
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { buildLessonStatusMap, getContinueLessonId } from "@/lib/course-access";
import { getActiveClassIdsForUser } from "@/lib/class-active";
import { resolveMediaReferences } from "@/lib/media-storage";
import { getClassCourseIds } from "@/lib/class-course-access";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
  if (!dbUser) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const activeClassIds = await getActiveClassIdsForUser(dbUser.id);

  // Lớp học student đang tham gia + courseId của lớp đó
  const memberships = await prisma.classMember.findMany({
    where: { userId: dbUser.id, classId: { in: activeClassIds } },
    select: { classId: true },
  });
  const memberClassIds = memberships.map((membership) => membership.classId);
  const classCourseIds = await getClassCourseIds(memberClassIds);
  const primaryLinked = await prisma.class.findMany({
    where: { courseId: { not: null } },
    select: { courseId: true },
  });
  const supplementaryLinked = await prisma.$queryRaw<Array<{ courseId: string }>>`
    SELECT DISTINCT "courseId" FROM "class_supplementary_courses"
  `;
  const allLinkedCourseIds = [...new Set([
    ...primaryLinked.map((item) => item.courseId).filter((id): id is string => Boolean(id)),
    ...supplementaryLinked.map((item) => item.courseId),
  ])];

  // Lấy courses:
  // 1. Không gắn với lớp nào (classId null) → public cho tất cả
  // 2. Gắn với lớp mà student đang học
  const courses = await prisma.course.findMany({
    where: {
      isPublished: true,
      OR: [
        { id: { notIn: allLinkedCourseIds } },  // Không gắn lớp nào → public
        { id: { in: classCourseIds } },         // Gắn với lớp student đang học
      ],
    },
    orderBy: { sortOrder: "asc" },
    include: {
      chapters: {
        orderBy: { sortOrder: "asc" },
        include: {
          lessons: {
            where: { isPublished: true },
            orderBy: { sortOrder: "asc" },
            select: { id: true, title: true, durationMins: true },
          },
        },
      },
    },
  });

  // Tính progress cho mỗi course
  const lessonIds = courses.flatMap(c =>
    c.chapters.flatMap(ch => ch.lessons.map(l => l.id))
  );
  const progress = await prisma.lessonProgress.findMany({
    where: { userId: dbUser.id, lessonId: { in: lessonIds } },
  });
  const progressMap = new Map(progress.map(p => [p.lessonId, p]));

  const classLessons = await prisma.classLesson.findMany({
    where: {
      completedAt: { not: null },
      lessonId: { in: lessonIds },
      classId: { in: memberClassIds },
    },
    select: { lessonId: true },
  });

  const lessonCourseId = new Map(
    courses.flatMap((course) => course.chapters.flatMap((chapter) =>
      chapter.lessons.map((lesson) => [lesson.id, course.id] as const)
    ))
  );
  const taughtByCourse = new Map<string, Set<string>>();
  for (const item of classLessons) {
    const courseId = lessonCourseId.get(item.lessonId);
    if (!courseId) continue;
    const taught = taughtByCourse.get(courseId) ?? new Set<string>();
    taught.add(item.lessonId);
    taughtByCourse.set(courseId, taught);
  }

  const items = courses.map(c => {
    const allLessons = c.chapters.flatMap(ch => ch.lessons);
    const isClassCourse = classCourseIds.includes(c.id);
    const taughtLessonIds = isClassCourse ? taughtByCourse.get(c.id) ?? new Set<string>() : undefined;
    const statuses = buildLessonStatusMap(allLessons, progressMap, taughtLessonIds);
    const effectiveLessons = taughtLessonIds
      ? allLessons.filter((lesson) => taughtLessonIds.has(lesson.id))
      : allLessons;
    const completed = effectiveLessons.filter(l => progressMap.get(l.id)?.completed).length;
    const progressPct = effectiveLessons.length > 0
      ? Math.round((completed / effectiveLessons.length) * 100)
      : 0;
    const inProgressLessonId = getContinueLessonId(allLessons, statuses);
    const status = effectiveLessons.length > 0 && completed === effectiveLessons.length
      ? "completed"
      : progressMap.size > 0 && effectiveLessons.some((lesson) => progressMap.has(lesson.id))
      ? "in_progress"
      : "not_started";

    return {
      id:          c.id,
      title:       c.title,
      description: c.description,
      hskLevel:    c.hskLevel,
      thumbnail:   c.thumbnail,
      totalLessons: effectiveLessons.length,
      completedLessons: completed,
      progressPct,
      pct:         progressPct,
      status,
      inProgressLessonId,
      isClassCourse, // badge "Khoá học lớp"
      chapters:    c.chapters.map(ch => ({
        id:      ch.id,
        title:   ch.title,
        lessons: ch.lessons,
      })),
    };
  });

  return NextResponse.json(await resolveMediaReferences({ courses: items, items }));
}
