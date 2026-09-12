// src/app/api/lessons/[lessonId]/route.ts
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { buildLessonStatusMap } from "@/lib/course-access";
import { getActiveClassIds } from "@/lib/class-active";
import { getVocabularyImageUrlMap } from "@/lib/vocabulary-images";
import { resolveMediaReferences } from "@/lib/media-storage";
import { getCourseClassIds } from "@/lib/class-course-access";

export async function GET(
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
    include: {
      vocabularies: {
        orderBy: { sortOrder: "asc" },
        include: { vocabulary: true },
      },
      chapter: {
        select: {
          id: true, title: true, sortOrder: true,
          course: {
            select: {
              id: true,
              title: true,
              hskLevel: true,
              isPublished: true,
              chapters: {
                orderBy: { sortOrder: "asc" },
                include: {
                  lessons: {
                    where: { isPublished: true },
                    orderBy: { sortOrder: "asc" },
                    select: { id: true, title: true, sortOrder: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  if (!lesson.chapter.course.isPublished) {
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

  // Lấy progress của user cho bài này
  const progressList = await prisma.lessonProgress.findMany({
    where: { userId, lessonId: { in: allLessonIds } },
    select: { lessonId: true, completed: true, completedAt: true, lastViewedAt: true },
  });
  const progressMap = new Map(progressList.map((item) => [item.lessonId, item]));
  const statusMap = buildLessonStatusMap(
    orderedLessons,
    progressMap,
    memberClassIds.length > 0 ? taughtLessonIds : undefined
  );
  const currentStatus = statusMap.get(lessonId);

  if (currentStatus === "locked") {
    return NextResponse.json({ error: "Lesson is locked" }, { status: 403 });
  }

  // Lấy userVocabulary để biết từ nào đã học
  const vocabIds = lesson.vocabularies.map(lv => lv.vocabulary.id);
  const userVocabs = await prisma.userVocabulary.findMany({
    where: { userId, vocabularyId: { in: vocabIds } },
    select: { vocabularyId: true, timesCorrect: true },
  });
  const learnedVocabIds = new Set(
    userVocabs.filter(uv => uv.timesCorrect > 0).map(uv => uv.vocabularyId)
  );
  const imageUrlMap = await getVocabularyImageUrlMap(vocabIds);

  // Tìm bài trước / bài sau trong toàn khoá, không chỉ trong cùng chapter.
  const currentIdx = orderedLessons.findIndex(l => l.id === lessonId);
  const prevCandidate = currentIdx > 0 ? orderedLessons[currentIdx - 1] : null;
  const progressAfterComplete = new Map(progressMap);
  progressAfterComplete.set(lessonId, {
    lessonId,
    completed: true,
    completedAt: new Date(),
    lastViewedAt: new Date(),
  });
  const afterCompleteStatusMap = buildLessonStatusMap(
    orderedLessons,
    progressAfterComplete,
    memberClassIds.length > 0 ? taughtLessonIds : undefined
  );
  const nextLesson = orderedLessons
    .slice(currentIdx + 1)
    .find((item) => afterCompleteStatusMap.get(item.id) !== "locked") ?? null;
  const prevLesson = prevCandidate && statusMap.get(prevCandidate.id) !== "locked"
    ? prevCandidate
    : null;

  // Cập nhật lastViewedAt
  const viewedAt = new Date();
  const progress = await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId, lessonId } },
    create: { userId, lessonId, completed: false, lastViewedAt: viewedAt },
    update: { lastViewedAt: viewedAt },
  });

  return NextResponse.json(await resolveMediaReferences({
    lesson: {
      id:           lesson.id,
      title:        lesson.title,
      titleChinese: lesson.titleChinese,
      pinyin:       lesson.pinyin,
      durationMins: lesson.durationMins,
      thumbnail:    lesson.thumbnail,    // ← thêm
      content:      lesson.content,
      vocabularies: lesson.vocabularies.map(lv => ({
        ...lv.vocabulary,
        imageUrls: imageUrlMap.get(lv.vocabulary.id) ?? [],
        alreadyLearned: learnedVocabIds.has(lv.vocabulary.id),
      })),
    },
    chapter: {
      id:    lesson.chapter.id,
      title: lesson.chapter.title,
    },
    course: {
      id: lesson.chapter.course.id,
      title: lesson.chapter.course.title,
      hskLevel: lesson.chapter.course.hskLevel,
    },
    progress: {
      completed:    progress.completed,
      completedAt:  progress.completedAt,
      lastViewedAt: progress.lastViewedAt,
    },
    navigation: {
      prev: prevLesson,
      next: nextLesson,
    },
  }));
}
