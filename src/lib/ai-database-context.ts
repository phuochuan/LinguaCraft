import "server-only";

import type { Role } from "@prisma/client";
import { prisma } from "./prisma";

type SafeViewer = {
  id: string;
  name: string;
  role: Role;
};

const COMMON_WORDS = new Set([
  "bao", "ban", "bai", "cho", "co", "cua", "dang", "duoc", "gi", "hoc", "khong",
  "la", "minh", "nao", "nhung", "toi", "trong", "tren", "va", "ve", "website",
]);

function fold(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase();
}

function searchTerms(message: string) {
  const terms = message.match(/[\p{Script=Han}]{1,8}|[\p{L}\p{N}]{2,30}/gu) ?? [];
  return [...new Set(terms.map((term) => term.trim()).filter((term) => !COMMON_WORDS.has(fold(term))))].slice(0, 6);
}

function boundedJson(value: unknown, maxChars = 12_000) {
  const serialized = JSON.stringify(value, null, 2);
  return serialized.length <= maxChars ? serialized : `${serialized.slice(0, maxChars)}\n[đã rút gọn]`;
}

async function getPublishedKnowledge(message: string) {
  const terms = searchTerms(message);
  const [courses, vocabulary] = await Promise.all([
    prisma.course.findMany({
      where: { isPublished: true },
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      take: 20,
      select: {
        title: true,
        description: true,
        hskLevel: true,
        chapters: {
          orderBy: { sortOrder: "asc" },
          select: {
            title: true,
            lessons: {
              where: { isPublished: true },
              orderBy: { sortOrder: "asc" },
              select: { title: true, titleChinese: true, durationMins: true },
            },
          },
        },
      },
    }),
    terms.length === 0 ? Promise.resolve([]) : prisma.vocabulary.findMany({
      where: {
        OR: terms.flatMap((term) => [
          { hanzi: { contains: term, mode: "insensitive" as const } },
          { pinyin: { contains: term, mode: "insensitive" as const } },
          { hanViet: { contains: term, mode: "insensitive" as const } },
          { meaningVi: { contains: term, mode: "insensitive" as const } },
        ]),
      },
      orderBy: [{ hskLevel: "asc" }, { hanzi: "asc" }],
      take: 20,
      select: {
        hanzi: true,
        pinyin: true,
        hanViet: true,
        meaningVi: true,
        exampleSentence: true,
        examplePinyin: true,
        exampleVi: true,
        hskLevel: true,
        contentType: true,
        wordType: true,
      },
    }),
  ]);
  return { courses, vocabulary };
}

async function getStudentContext(viewer: SafeViewer) {
  const [profile, classes, assignments, upcomingSessions] = await Promise.all([
    prisma.user.findUnique({
      where: { id: viewer.id },
      select: {
        name: true,
        xp: true,
        level: true,
        streakDays: true,
        maxStreak: true,
        lastStudyDate: true,
        _count: { select: { lessonProgress: true, userVocabulary: true, quizSessions: true } },
      },
    }),
    prisma.$queryRaw<Array<{ name: string; scheduleNote: string | null; courseTitle: string | null; classXp: number }>>`
      SELECT c.name, c."scheduleNote", course.title AS "courseTitle", cm."classXp"
      FROM class_members cm
      JOIN classes c ON c.id = cm."classId"
      LEFT JOIN courses course ON course.id = c."courseId"
      WHERE cm."userId" = ${viewer.id} AND c."isActive" = TRUE
      ORDER BY c.name
      LIMIT 20
    `,
    prisma.$queryRaw<Array<{ title: string; className: string; deadline: Date; maxAttempts: number; allowLate: boolean }>>`
      SELECT a.title, c.name AS "className", a.deadline, a."maxAttempts", a."allowLate"
      FROM assignments a
      JOIN classes c ON c.id = a."classId"
      WHERE (
        (a."assignType" = 'CLASS' AND EXISTS (
          SELECT 1 FROM class_members cm WHERE cm."classId" = a."classId" AND cm."userId" = ${viewer.id}
        ))
        OR
        (a."assignType" = 'INDIVIDUAL' AND EXISTS (
          SELECT 1 FROM assignment_assignees aa WHERE aa."assignmentId" = a.id AND aa."userId" = ${viewer.id}
        ))
      )
      ORDER BY a.deadline DESC
      LIMIT 20
    `,
    prisma.$queryRaw<Array<{ className: string; date: Date; startTime: string; endTime: string; location: string | null; isOnline: boolean; status: string }>>`
      SELECT c.name AS "className", cs.date, cs."startTime", cs."endTime", cs.location, cs."isOnline", cs.status::text
      FROM class_sessions cs
      JOIN classes c ON c.id = cs."classId"
      JOIN class_members cm ON cm."classId" = c.id AND cm."userId" = ${viewer.id}
      WHERE cs.date >= CURRENT_DATE - INTERVAL '1 day'
      ORDER BY cs.date, cs."startTime"
      LIMIT 20
    `,
  ]);
  return { profile, classes, assignments, upcomingSessions };
}

async function getTeacherContext(viewer: SafeViewer) {
  const [counts, classes] = await Promise.all([
    Promise.all([
      prisma.user.count({ where: { role: "student", enabled: true } }),
      prisma.class.count({ where: { isActive: true } }),
      prisma.course.count({ where: { isPublished: true } }),
      prisma.assignment.count(),
    ]),
    prisma.class.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      take: 30,
      select: {
        name: true,
        scheduleNote: true,
        course: { select: { title: true } },
        _count: { select: { members: true, assignments: true } },
      },
    }),
  ]);
  return {
    viewer: { name: viewer.name, role: viewer.role },
    totals: { activeStudents: counts[0], activeClasses: counts[1], publishedCourses: counts[2], assignments: counts[3] },
    classes,
  };
}

export async function getSafeDatabaseContext(viewer: SafeViewer, message: string) {
  const [published, personalized] = await Promise.all([
    getPublishedKnowledge(message),
    viewer.role === "student" ? getStudentContext(viewer) : getTeacherContext(viewer),
  ]);

  return boundedJson({
    generatedAt: new Date().toISOString(),
    scope: viewer.role === "student"
      ? "Dữ liệu công khai và dữ liệu học tập của chính người đang đăng nhập"
      : "Dữ liệu công khai và số liệu quản trị tổng hợp không chứa thông tin định danh học viên",
    published,
    personalized,
  });
}
