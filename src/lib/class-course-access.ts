import { prisma } from "@/lib/prisma";

export async function getClassCourseIds(classIds: string[]) {
  if (classIds.length === 0) return [];

  const classes = await prisma.class.findMany({
    where: { id: { in: classIds } },
    select: { courseId: true },
  });
  const supplementary = await prisma.$queryRaw<Array<{ courseId: string }>>`
    SELECT "courseId"
    FROM "class_supplementary_courses"
    WHERE "classId" = ANY(${classIds}::text[])
  `;

  return [...new Set([
    ...classes.map((item) => item.courseId).filter((id): id is string => Boolean(id)),
    ...supplementary.map((item) => item.courseId),
  ])];
}

export async function getCourseClassIds(courseId: string) {
  const primary = await prisma.class.findMany({ where: { courseId }, select: { id: true } });
  const supplementary = await prisma.$queryRaw<Array<{ classId: string }>>`
    SELECT "classId" FROM "class_supplementary_courses" WHERE "courseId" = ${courseId}
  `;

  return [...new Set([
    ...primary.map((item) => item.id),
    ...supplementary.map((item) => item.classId),
  ])];
}

export async function classHasCourse(classId: string, courseId: string) {
  const primary = await prisma.class.count({ where: { id: classId, courseId } });
  if (primary > 0) return true;
  const rows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS(
      SELECT 1 FROM "class_supplementary_courses"
      WHERE "classId" = ${classId} AND "courseId" = ${courseId}
    ) AS "exists"
  `;
  return rows[0]?.exists ?? false;
}
