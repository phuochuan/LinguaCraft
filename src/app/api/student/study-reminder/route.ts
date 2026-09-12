import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function validTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

async function currentStudent() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return prisma.user.findFirst({
    where: { id: session.user.id, role: "student", enabled: true },
    select: { id: true },
  });
}

export async function GET() {
  const user = await currentStudent();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const reminder = await prisma.dailyStudyReminder.findUnique({
    where: { userId: user.id },
    select: { enabled: true, time: true, timezone: true },
  });
  const pushDevices = await prisma.pushSubscription.count({ where: { userId: user.id } });

  return NextResponse.json({
    reminder: reminder ?? { enabled: false, time: "19:00", timezone: "Asia/Ho_Chi_Minh" },
    pushEnabled: pushDevices > 0,
  });
}

export async function PUT(request: NextRequest) {
  const user = await currentStudent();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const enabled = body?.enabled;
  const time = typeof body?.time === "string" ? body.time.trim() : "";
  const timezone = typeof body?.timezone === "string" ? body.timezone.trim() : "";

  if (typeof enabled !== "boolean") {
    return NextResponse.json({ error: "Trạng thái nhắc học không hợp lệ" }, { status: 400 });
  }
  if (!TIME_PATTERN.test(time)) {
    return NextResponse.json({ error: "Giờ nhắc phải có định dạng HH:mm" }, { status: 400 });
  }
  if (!timezone || timezone.length > 100 || !validTimezone(timezone)) {
    return NextResponse.json({ error: "Múi giờ không hợp lệ" }, { status: 400 });
  }
  if (enabled) {
    const pushDevices = await prisma.pushSubscription.count({ where: { userId: user.id } });
    if (pushDevices === 0) {
      return NextResponse.json(
        { error: "Hãy cho phép thông báo trên thiết bị trước khi bật lịch nhắc." },
        { status: 409 },
      );
    }
  }

  const existing = await prisma.dailyStudyReminder.findUnique({
    where: { userId: user.id },
    select: { enabled: true, time: true, timezone: true },
  });
  const scheduleChanged = existing
    ? existing.time !== time || existing.timezone !== timezone || (!existing.enabled && enabled)
    : true;

  const reminder = await prisma.dailyStudyReminder.upsert({
    where: { userId: user.id },
    create: { userId: user.id, enabled, time, timezone },
    update: { enabled, time, timezone, ...(scheduleChanged ? { lastSentOn: null } : {}) },
    select: { enabled: true, time: true, timezone: true },
  });

  return NextResponse.json({ reminder, pushEnabled: true });
}
