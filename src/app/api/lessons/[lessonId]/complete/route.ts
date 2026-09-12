// src/app/api/lessons/[lessonId]/complete/route.ts
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { addXP, updateStreak, XP_REWARDS } from "@/lib/xp";
import { buildLessonStatusMap } from "@/lib/course-access";
import { getActiveClassIds } from "@/lib/class-active";
import { getCourseClassIds } from "@/lib/class-course-access";

export async function POST(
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

  // Kiểm tra bài có tồn tại và user được phép học bài này không
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId, isPublished: true },
    select: {
      id: true,
      title: true,
      _count: { select: { vocabularies: true } },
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

  // Tạo/cập nhật LessonProgress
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
  const existing = progressMap.get(lessonId);

  if (statusMap.get(lessonId) === "locked") {
    return NextResponse.json({ error: "Lesson is locked" }, { status: 403 });
  }

  if (existing?.completed) {
    return NextResponse.json({ message: "Already completed", xpEarned: 0 });
  }

  await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId, lessonId } },
    create: { userId, lessonId, completed: true, completedAt: new Date() },
    update: { completed: true, completedAt: new Date() },
  });

  // Tạo UserVocabulary records cho từng từ trong bài (nếu chưa có)
  const lessonVocab = await prisma.lessonVocabulary.findMany({
    where: { lessonId },
    select: { vocabularyId: true },
  });

  for (const lv of lessonVocab) {
    await prisma.userVocabulary.upsert({
      where: { userId_vocabularyId: { userId, vocabularyId: lv.vocabularyId } },
      create: {
        userId,
        vocabularyId: lv.vocabularyId,
        interval: 1,
        nextReviewAt: new Date(),
      },
      update: {}, // Không ghi đè nếu đã có data spaced repetition
    });
  }

  // Cộng XP + cập nhật streak
  const completedLessonIds = new Set(
    progressList.filter((item) => item.completed).map((item) => item.lessonId)
  );
  completedLessonIds.add(lessonId);
  const courseCompleted = allLessonIds.length > 0
    && allLessonIds.every((id) => completedLessonIds.has(id));

  let newXP = await addXP(prisma, userId, XP_REWARDS.LESSON_COMPLETE);
  if (courseCompleted) {
    newXP = await addXP(prisma, userId, XP_REWARDS.COURSE_COMPLETE);
  }
  const newStreak = await updateStreak(prisma, userId);

  return NextResponse.json({
    message:     "Lesson completed",
    xpEarned:    XP_REWARDS.LESSON_COMPLETE + (courseCompleted ? XP_REWARDS.COURSE_COMPLETE : 0),
    totalXP:     newXP,
    streakDays:  newStreak,
    wordsLearned: lesson._count.vocabularies,
    courseCompleted,
  });
}
