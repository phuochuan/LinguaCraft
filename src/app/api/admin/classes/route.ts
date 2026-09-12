// src/app/api/admin/classes/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { countActiveClasses, getActiveClassIds } from "@/lib/class-active";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
}

async function generateJoinCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const joinCode = Math.random().toString(36).slice(2, 8).toUpperCase();
    const existing = await prisma.class.findUnique({
      where: { joinCode },
      select: { id: true },
    });
    if (!existing) return joinCode;
  }

  throw new Error("Không tạo được mã lớp duy nhất");
}

// GET — danh sách lớp + stats
export async function GET(req: NextRequest) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") ?? "";
  const status = searchParams.get("status") ?? "active";
  if (!["active", "closed", "all"].includes(status)) {
    return NextResponse.json({ error: "Trạng thái lớp không hợp lệ" }, { status: 400 });
  }
  const activeClassIds = await getActiveClassIds();

  const classes = await prisma.class.findMany({
    where: {
      ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
      ...(status === "active" ? { isActive: true } : {}),
      ...(status === "closed" ? { isActive: false } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      _count:    { select: { members: true } },
      members:   { select: { userId: true } },
      schedules: { select: { dayOfWeek: true, startTime: true, endTime: true, isOnline: true } },
      course:    { select: { id: true, title: true, hskLevel: true } },
    },
  });

  // Stats
  const [totalStudents, activeClasses, weeklySchedules] = await Promise.all([
    activeClassIds.length > 0
      ? prisma.classMember.count({ where: { classId: { in: activeClassIds } } })
      : 0,
    countActiveClasses(),
    activeClassIds.length > 0
      ? prisma.classSchedule.count({ where: { classId: { in: activeClassIds } } })
      : 0,
  ]);

  return NextResponse.json({
    classes: classes.map(c => ({
      id:          c.id,
      name:        c.name,
      joinCode:    c.joinCode,
      scheduleNote: c.scheduleNote,
      studentCount: c._count.members,
      schedules:   c.schedules,
      course:      c.course,
      createdAt:   c.createdAt,
      closedAt:    c.closedAt,
      isActive:    c.isActive,
    })),
    stats: { activeClasses, totalStudents, weeklySchedules },
  });
}

// POST — tạo lớp mới
export async function POST(req: NextRequest) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { name, courseId, scheduleNote } = await req.json();
  if (!String(name ?? "").trim()) {
    return NextResponse.json({ error: "Tên lớp là bắt buộc" }, { status: 400 });
  }

  if (courseId) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });
    if (!course) return NextResponse.json({ error: "Khoá học không tồn tại" }, { status: 400 });
  }

  const joinCode = await generateJoinCode();

  const cls = await prisma.class.create({
    data: {
      name: String(name).trim(),
      joinCode,
      scheduleNote: scheduleNote || null,
      teacherId:    user.id,
      ...(courseId ? { course: { connect: { id: courseId } } } : {}),
    },
  });

  return NextResponse.json({ class: cls }, { status: 201 });
}
