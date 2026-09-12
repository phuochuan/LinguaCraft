// src/app/api/admin/classes/[classId]/schedules/[scheduleId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isClassActive } from "@/lib/class-active";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true } });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string; scheduleId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId, scheduleId } = await params;
  const body = await req.json();
  if (!(await isClassActive(classId))) {
    return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  }
  const existing = await prisma.classSchedule.findFirst({
    where: { id: scheduleId, classId },
    select: { id: true },
  });
  if (!existing) return NextResponse.json({ error: "Không tìm thấy lịch học" }, { status: 404 });

  const schedule = await prisma.classSchedule.update({
    where: { id: scheduleId },
    data: {
      ...(body.dayOfWeek  !== undefined && { dayOfWeek:  body.dayOfWeek }),
      ...(body.startTime  !== undefined && { startTime:  body.startTime }),
      ...(body.endTime    !== undefined && { endTime:    body.endTime }),
      ...(body.location   !== undefined && { location:   body.location || null }),
      ...(body.isOnline   !== undefined && { isOnline:   body.isOnline }),
    },
  });

  return NextResponse.json({ schedule });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string; scheduleId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId, scheduleId } = await params;
  if (!(await isClassActive(classId))) {
    return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  }
  const existing = await prisma.classSchedule.findFirst({
    where: { id: scheduleId, classId },
    select: { id: true },
  });
  if (!existing) return NextResponse.json({ error: "Không tìm thấy lịch học" }, { status: 404 });

  await prisma.classSchedule.delete({ where: { id: scheduleId } });
  return NextResponse.json({ ok: true });
}
