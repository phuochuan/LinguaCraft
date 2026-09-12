import type { HskLevel, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveClassIdsForUser } from "@/lib/class-active";
import { getClassCourseIds } from "@/lib/class-course-access";

export type StudentLearningScope = {
  classIds: string[];
  courseIds: string[];
  hskLevels: HskLevel[];
  taughtLessonIds: string[];
  vocabularyIds: string[];
};

export async function getStudentLearningScope(userId: string): Promise<StudentLearningScope> {
  const activeClassIds = await getActiveClassIdsForUser(userId);
  if (activeClassIds.length === 0) {
    return { classIds: [], courseIds: [], hskLevels: [], taughtLessonIds: [], vocabularyIds: [] };
  }

  const memberships = await prisma.classMember.findMany({
    where: { userId, classId: { in: activeClassIds } },
    select: {
      classId: true,
    },
  });
  const classIds = memberships.map((membership) => membership.classId);
  const courseIds = await getClassCourseIds(classIds);
  const hskLevels = (await prisma.course.findMany({
    where: { id: { in: courseIds } },
    select: { hskLevel: true },
  })).map((course) => course.hskLevel);

  if (classIds.length === 0) {
    return { classIds: [], courseIds, hskLevels, taughtLessonIds: [], vocabularyIds: [] };
  }

  const taughtLessons = await prisma.classLesson.findMany({
    where: { classId: { in: classIds }, completedAt: { not: null } },
    select: {
      lessonId: true,
      lesson: {
        select: {
          chapter: {
            select: {
              courseId: true,
              course: { select: { hskLevel: true } },
            },
          },
        },
      },
    },
  });
  const lessonIds = [...new Set(taughtLessons.map((lesson) => lesson.lessonId))];
  for (const lesson of taughtLessons) {
    const courseId = lesson.lesson.chapter.courseId;
    const hskLevel = lesson.lesson.chapter.course.hskLevel;
    if (!courseIds.includes(courseId)) courseIds.push(courseId);
    if (!hskLevels.includes(hskLevel)) hskLevels.push(hskLevel);
  }

  if (lessonIds.length === 0) {
    return { classIds, courseIds, hskLevels, taughtLessonIds: [], vocabularyIds: [] };
  }

  const lessonVocabs = await prisma.lessonVocabulary.findMany({
    where: { lessonId: { in: lessonIds } },
    select: { vocabularyId: true },
  });

  return {
    classIds,
    courseIds,
    hskLevels,
    taughtLessonIds: lessonIds,
    vocabularyIds: [...new Set(lessonVocabs.map((vocab) => vocab.vocabularyId))],
  };
}

export async function getEligibleFlashcardVocabularyIds(userId: string): Promise<string[]> {
  const scope = await getStudentLearningScope(userId);
  return scope.vocabularyIds;
}

export function buildEligibleVocabularyWhere(eligibleIds: string[]): Prisma.VocabularyWhereInput {
  if (eligibleIds.length === 0) return { id: { in: [] } };
  return { id: { in: eligibleIds } };
}
