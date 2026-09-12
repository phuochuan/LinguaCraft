// src/app/api/admin/classes/[classId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isClassActive, softDeleteClass } from "@/lib/class-active";
import { resolveMediaReferences } from "@/lib/media-storage";
import { buildClassLeaderboard } from "@/lib/class-leaderboard";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;

  const cls = await prisma.class.findUnique({
    where: { id: classId },
    include: {
      course:    { select: { id: true, title: true, hskLevel: true } },
      schedules: { orderBy: { dayOfWeek: "asc" } },
      members: {
        select: {
          id: true,
          joinedAt: true,
          xpAtJoin: true,
          xpAtClose: true,
          classXp: true,
          user: {
            select: {
              id: true, name: true, email: true, image: true,
              xp: true, level: true, streakDays: true,
              leaderboardNickname: true,
            },
          },
        },
        orderBy: { joinedAt: "asc" }, // ← ClassMember dùng joinedAt không phải createdAt
      },
      // ← bỏ sessions vì chưa có relation trên Class
    },
  });

  if (!cls) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const leaderboard = buildClassLeaderboard(cls.members, {
    includeAll: true,
    revealRealNames: true,
  });
  const leaderboardByUserId = new Map(leaderboard.map((entry) => [entry.userId, entry]));

  const [totalSessions, doneSessions, scheduleExceptions] = await Promise.all([
    prisma.classSession.count({ where: { classId } }),
    prisma.classSession.count({ where: { classId, status: "COMPLETED" } }),
    prisma.classSession.findMany({
      where: { classId, status: "CANCELLED", makeupForSessionId: null },
      include: { makeupSession: true },
      orderBy: { date: "desc" },
      take: 100,
    }),
  ]);

  return NextResponse.json(await resolveMediaReferences({
    class: {
      id:           cls.id,
      name:         cls.name,
      joinCode:     cls.joinCode,
      scheduleNote: cls.scheduleNote,
      isActive:     cls.isActive,
      closedAt:     cls.closedAt,
      course:       cls.course ?? null,
      schedules:    cls.schedules,
      scheduleExceptions,
      members:      cls.members.map(m => ({
        ...m.user,
        joinedAt: m.joinedAt,
        classXp: leaderboardByUserId.get(m.user.id)?.xp ?? 0,
        classRank: leaderboardByUserId.get(m.user.id)?.rank ?? 0,
      })),
      leaderboard,
      stats: {
        totalStudents:     cls.members.length,
        totalSessions,
        doneSessions,
        remainingSessions: totalSessions - doneSessions,
      },
    },
  }));
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;
  const { name, courseId, scheduleNote } = await req.json();

  if (name !== undefined && !String(name).trim()) {
    return NextResponse.json({ error: "Tên lớp là bắt buộc" }, { status: 400 });
  }

  if (courseId) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });
    if (!course) return NextResponse.json({ error: "Khoá học không tồn tại" }, { status: 400 });
  }

  if (!(await isClassActive(classId))) {
    return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  }

  const cls = await prisma.class.update({
    where: { id: classId },
    data: {
      ...(name         !== undefined && { name: String(name).trim() }),
      ...(scheduleNote !== undefined && { scheduleNote: scheduleNote || null }),
      ...(courseId     !== undefined && { courseId: courseId || null }),
    },
  });

  return NextResponse.json({ class: cls });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;
  const deletedCount = await softDeleteClass(classId);
  if (deletedCount === 0) {
    return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
