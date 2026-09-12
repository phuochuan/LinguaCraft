import { NextRequest, NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { sendPushNotification } from "@/lib/firebase-admin";
import { prisma } from "@/lib/prisma";

const MAX_RECIPIENTS = 100;

export async function GET(request: NextRequest) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = request.nextUrl.searchParams.get("q")?.trim().slice(0, 100) ?? "";
  const users = await prisma.user.findMany({
    where: {
      role: "student",
      enabled: true,
      ...(q ? {
        OR: [
          { name: { contains: q, mode: "insensitive" as const } },
          { email: { contains: q, mode: "insensitive" as const } },
        ],
      } : {}),
    },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    take: 20,
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      _count: { select: { pushSubscriptions: true } },
    },
  });

  return NextResponse.json({
    users: users.map(({ _count, ...user }) => ({ ...user, pushDevices: _count.pushSubscriptions })),
  });
}

export async function POST(request: NextRequest) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const recipientIds = Array.isArray(body?.recipientIds)
    ? [...new Set(body.recipientIds.filter((value: unknown): value is string => typeof value === "string"))]
    : [];
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const content = typeof body?.body === "string" ? body.body.trim() : "";
  const link = typeof body?.link === "string" ? body.link.trim() : "";

  if (recipientIds.length === 0) return NextResponse.json({ error: "Hãy chọn ít nhất một người nhận" }, { status: 400 });
  if (recipientIds.length > MAX_RECIPIENTS) return NextResponse.json({ error: `Mỗi lần gửi tối đa ${MAX_RECIPIENTS} người` }, { status: 400 });
  if (!title || title.length > 120) return NextResponse.json({ error: "Tiêu đề phải có từ 1 đến 120 ký tự" }, { status: 400 });
  if (!content || content.length > 1000) return NextResponse.json({ error: "Nội dung phải có từ 1 đến 1000 ký tự" }, { status: 400 });
  if (link && (!link.startsWith("/") || link.startsWith("//") || link.length > 500)) {
    return NextResponse.json({ error: "Đường dẫn phải là đường dẫn nội bộ bắt đầu bằng /" }, { status: 400 });
  }

  const recipients = await prisma.user.findMany({
    where: { id: { in: recipientIds }, role: "student", enabled: true },
    select: { id: true },
  });
  if (recipients.length !== recipientIds.length) {
    return NextResponse.json({ error: "Danh sách người nhận có tài khoản không hợp lệ" }, { status: 400 });
  }

  await prisma.notification.createMany({
    data: recipients.map(({ id }) => ({
      userId: id,
      type: "SYSTEM",
      title,
      body: content,
      link: link || null,
    })),
  });

  const deliveries = await Promise.all(recipients.map(({ id }) =>
    sendPushNotification({ userId: id, title, body: content, link: link || null })
      .catch((error) => {
        console.error("[admin-push-notification]", error);
        return { sent: 0, skipped: false };
      })
  ));

  return NextResponse.json({
    ok: true,
    recipients: recipients.length,
    pushSent: deliveries.reduce((total, delivery) => total + delivery.sent, 0),
  });
}
