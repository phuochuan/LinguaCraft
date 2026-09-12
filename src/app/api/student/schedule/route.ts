// src/app/api/student/schedule/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getActiveClassIdsForUser } from "@/lib/class-active";
import { resolveMediaReferences } from "@/lib/media-storage";

type ScheduleDayItem = {
  scheduleId: string;
  sessionId: string | null;
  classId: string;
  className: string;
  teacherName: string;
  teacherImage: string | null;
  date: string;
  startTime: string;
  endTime: string;
  location: string | null;
  isOnline: boolean;
  status: string;
  cancelReason: string | null;
  isMakeup: boolean;
  makeupForDate: string | null;
  makeupDate: string | null;
  makeupStartTime: string | null;
  makeupEndTime: string | null;
  course: { id: string; title: string; hskLevel: string } | null;
};

function getMonday(d: Date) {
  const date = new Date(d);
  const day  = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

function localDateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function parseLocalDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  return localDateKey(date) === value ? date : null;
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, streakDays: true, xp: true },
  });
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const weekParam = req.nextUrl.searchParams.get("week");
  const requestedMonday = weekParam ? parseLocalDateOnly(weekParam) : getMonday(new Date());
  if (!requestedMonday) {
    return NextResponse.json({ error: "Bạn kiểm tra lại ngày bắt đầu tuần giúp chúng mình nhé." }, { status: 400 });
  }
  const monday    = requestedMonday;
  const sunday    = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  // Lấy lớp user đang tham gia — chỉ dùng fields có trong schema
  const activeClassIds = await getActiveClassIdsForUser(dbUser.id);
  const memberships = await prisma.classMember.findMany({
    where: { userId: dbUser.id, classId: { in: activeClassIds } },
    include: {
      class: {
        include: {
          schedules: true,
          members:   { select: { userId: true } },
          // course đã có relation rồi
          course: { select: { id: true, title: true, hskLevel: true } },
        },
      },
    },
  });

  // Lấy teacherId → query teacher riêng
  const teacherIds = [...new Set(memberships.map(m => m.class.teacherId))];
  const teachers   = await prisma.user.findMany({
    where: { id: { in: teacherIds } },
    select: { id: true, name: true, image: true },
  });
  const teacherMap = new Map(teachers.map(t => [t.id, t]));

  const classSessions = activeClassIds.length > 0
    ? await prisma.classSession.findMany({
        where: { classId: { in: activeClassIds }, date: { gte: monday, lte: sunday } },
        include: { makeupFor: true, makeupSession: true },
      })
    : [];
  const cancellationByOccurrence = new Map(
    classSessions
      .filter((item) => item.status === "CANCELLED" && !item.makeupForSessionId)
      .map((item) => [`${item.scheduleId}:${localDateKey(item.date)}`, item]),
  );

  // Build lịch theo ngày trong tuần (1=T2 ... 7=CN)
  const days: Record<number, ScheduleDayItem[]> = { 1:[], 2:[], 3:[], 4:[], 5:[], 6:[], 7:[] };
  const now = new Date();

  for (const m of memberships) {
    const cls     = m.class;
    const teacher = teacherMap.get(cls.teacherId);

    for (const schedule of cls.schedules) {
      // Tính ngày cụ thể của buổi học trong tuần này
      const dayDate = new Date(monday);
      dayDate.setDate(monday.getDate() + (schedule.dayOfWeek - 1));
      dayDate.setHours(0, 0, 0, 0);
      const occurrenceKey = `${schedule.id}:${localDateKey(dayDate)}`;
      const cancellation = cancellationByOccurrence.get(occurrenceKey);

      // Tính status
      const startDt = new Date(dayDate);
      const [sh, sm] = schedule.startTime.split(":").map(Number);
      startDt.setHours(sh, sm, 0, 0);

      const endDt = new Date(dayDate);
      const [eh, em] = schedule.endTime.split(":").map(Number);
      endDt.setHours(eh, em, 0, 0);

      let status: string;
      if      (cancellation)                                         status = "CANCELLED";
      else if (now > endDt)                                          status = "COMPLETED";
      else if (now >= startDt && now <= endDt)                       status = "ONGOING";
      else if (dayDate.toDateString() === now.toDateString())        status = "TODAY";
      else                                                           status = "SCHEDULED";

      days[schedule.dayOfWeek].push({
        scheduleId:   schedule.id,
        sessionId:    cancellation?.id ?? null,
        classId:      cls.id,
        className:    cls.name,
        teacherName:  teacher?.name  ?? "Giáo viên",
        teacherImage: teacher?.image ?? null,
        date:         dayDate.toISOString(),
        startTime:    schedule.startTime,
        endTime:      schedule.endTime,
        location:     schedule.location,
        isOnline:     schedule.isOnline,
        status,
        cancelReason: cancellation?.cancelReason ?? null,
        isMakeup: false,
        makeupForDate: null,
        makeupDate: cancellation?.makeupSession?.date.toISOString() ?? null,
        makeupStartTime: cancellation?.makeupSession?.startTime ?? null,
        makeupEndTime: cancellation?.makeupSession?.endTime ?? null,
        course:       cls.course,
      });
    }
  }

  for (const makeup of classSessions.filter((item) => item.makeupForSessionId && item.makeupFor)) {
    const membership = memberships.find((item) => item.class.id === makeup.classId);
    if (!membership) continue;
    const teacher = teacherMap.get(membership.class.teacherId);
    const date = new Date(makeup.date);
    const dayOfWeek = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
    const startDt = new Date(date);
    const [startHour, startMinute] = makeup.startTime.split(":").map(Number);
    startDt.setHours(startHour, startMinute, 0, 0);
    const endDt = new Date(date);
    const [endHour, endMinute] = makeup.endTime.split(":").map(Number);
    endDt.setHours(endHour, endMinute, 0, 0);
    let status = "SCHEDULED";
    if (now > endDt) status = "COMPLETED";
    else if (now >= startDt) status = "ONGOING";
    else if (date.toDateString() === now.toDateString()) status = "TODAY";

    days[dayOfWeek].push({
      scheduleId: makeup.scheduleId,
      sessionId: makeup.id,
      classId: makeup.classId,
      className: membership.class.name,
      teacherName: teacher?.name ?? "Giáo viên",
      teacherImage: teacher?.image ?? null,
      date: makeup.date.toISOString(),
      startTime: makeup.startTime,
      endTime: makeup.endTime,
      location: makeup.location,
      isOnline: makeup.isOnline,
      status,
      cancelReason: null,
      isMakeup: true,
      makeupForDate: makeup.makeupFor?.date.toISOString() ?? null,
      makeupDate: null,
      makeupStartTime: null,
      makeupEndTime: null,
      course: membership.class.course,
    });
  }

  // Sort mỗi ngày theo giờ bắt đầu
  for (const d of Object.values(days)) {
    d.sort((a, b) => a.startTime.localeCompare(b.startTime));
  }

  return NextResponse.json(await resolveMediaReferences({
    week: {
      monday: monday.toISOString(),
      sunday: sunday.toISOString(),
    },
    days,
    userStreak: dbUser.streakDays,
    userXP:     dbUser.xp,
    classes:    memberships.map(m => ({
      id:   m.class.id,
      name: m.class.name,
    })),
  }));
}
