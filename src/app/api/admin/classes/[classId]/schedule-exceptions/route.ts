import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;

function parseDateOnly(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

function scheduleDay(date: Date) {
  return date.getUTCDay() === 0 ? 7 : date.getUTCDay();
}

function validTimeRange(startTime: unknown, endTime: unknown) {
  return typeof startTime === "string" && typeof endTime === "string"
    && TIME_PATTERN.test(startTime) && TIME_PATTERN.test(endTime) && startTime < endTime;
}

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true } });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });

  const scheduleId = typeof body.scheduleId === "string" ? body.scheduleId : "";
  const cancelledDate = parseDateOnly(body.cancelledDate);
  const cancelReason = typeof body.cancelReason === "string"
    ? body.cancelReason.normalize("NFC").trim().slice(0, 500)
    : "";
  const makeup = body.makeup && typeof body.makeup === "object" && !Array.isArray(body.makeup)
    ? body.makeup as Record<string, unknown>
    : null;

  const schedule = await prisma.classSchedule.findFirst({
    where: { id: scheduleId, classId, class: { isActive: true } },
  });
  if (!schedule) return NextResponse.json({ error: "Không tìm thấy lịch học" }, { status: 404 });
  if (!cancelledDate || scheduleDay(cancelledDate) !== schedule.dayOfWeek) {
    return NextResponse.json(
      { error: `Ngày nghỉ phải đúng ${schedule.dayOfWeek === 7 ? "Chủ Nhật" : `thứ ${schedule.dayOfWeek + 1}`} của lịch học` },
      { status: 400 },
    );
  }

  let makeupDate: Date | null = null;
  if (makeup) {
    makeupDate = parseDateOnly(makeup.date);
    if (!makeupDate || makeupDate <= cancelledDate) {
      return NextResponse.json({ error: "Ngày học bù phải sau ngày nghỉ" }, { status: 400 });
    }
    if (!validTimeRange(makeup.startTime, makeup.endTime)) {
      return NextResponse.json({ error: "Giờ học bù không hợp lệ" }, { status: 400 });
    }
  }

  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.classSession.findFirst({
      where: { scheduleId, classId, date: cancelledDate, makeupForSessionId: null },
      include: { makeupSession: true },
    });

    const cancellation = existing
      ? await tx.classSession.update({
          where: { id: existing.id },
          data: {
            startTime: schedule.startTime,
            endTime: schedule.endTime,
            location: schedule.location,
            isOnline: schedule.isOnline,
            status: "CANCELLED",
            cancelReason: cancelReason || null,
            cancelledBy: teacher.id,
          },
        })
      : await tx.classSession.create({
          data: {
            scheduleId,
            classId,
            date: cancelledDate,
            startTime: schedule.startTime,
            endTime: schedule.endTime,
            location: schedule.location,
            isOnline: schedule.isOnline,
            status: "CANCELLED",
            cancelReason: cancelReason || null,
            cancelledBy: teacher.id,
          },
        });

    if (existing?.makeupSession) {
      await tx.classSession.delete({ where: { id: existing.makeupSession.id } });
    }

    const makeupSession = makeup && makeupDate
      ? await tx.classSession.create({
          data: {
            scheduleId,
            classId,
            date: makeupDate,
            startTime: String(makeup.startTime),
            endTime: String(makeup.endTime),
            location: typeof makeup.location === "string" && makeup.location.trim()
              ? makeup.location.normalize("NFC").trim().slice(0, 500)
              : null,
            isOnline: makeup.isOnline === true,
            status: "SCHEDULED",
            makeupForSessionId: cancellation.id,
          },
        })
      : null;

    return { cancellation, makeupSession };
  });

  return NextResponse.json(saved, { status: 201 });
}
