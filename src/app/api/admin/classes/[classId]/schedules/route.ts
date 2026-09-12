// src/app/api/admin/classes/[classId]/schedules/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isClassActive } from "@/lib/class-active";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true } });
}

// POST — thêm lịch học
export async function POST(req: NextRequest, { params }: { params: Promise<{ classId: string }> }) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;
  const { dayOfWeek, startTime, endTime, location, isOnline } = await req.json();
  const day = Number(dayOfWeek);

  if (!Number.isInteger(day) || day < 1 || day > 7 || !startTime || !endTime) {
    return NextResponse.json({ error: "Thiếu thông tin lịch học" }, { status: 400 });
  }

  if (!(await isClassActive(classId))) {
    return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  }

  const schedule = await prisma.classSchedule.create({
    data: { classId, dayOfWeek: day, startTime, endTime, location: location || null, isOnline: isOnline ?? false },
  });

  return NextResponse.json({ schedule }, { status: 201 });
}
