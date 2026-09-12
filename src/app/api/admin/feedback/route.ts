import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireTeacher } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { sendPushNotification } from "@/lib/firebase-admin";

const FEEDBACK_TYPES = new Set(["IDEA", "FEEDBACK", "BUG"]);
const FEEDBACK_STATUSES = new Set(["NEW", "REVIEWED", "RESOLVED"]);
const PAGE_SIZE = 20;

export async function GET(request: NextRequest) {
  const teacher = await requireTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const q = params.get("q")?.trim().slice(0, 200) ?? "";
  const requestedType = params.get("type") ?? "";
  const requestedStatus = params.get("status") ?? "";
  const type = FEEDBACK_TYPES.has(requestedType) ? requestedType : "";
  const status = FEEDBACK_STATUSES.has(requestedStatus) ? requestedStatus : "";
  const parsedPage = Number.parseInt(params.get("page") ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const where: Prisma.StudentFeedbackWhereInput = {
    ...(type ? { type } : {}),
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { subject: { contains: q, mode: "insensitive" } },
            { content: { contains: q, mode: "insensitive" } },
            { user: { name: { contains: q, mode: "insensitive" } } },
            { user: { email: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [feedback, filteredCount, totalCount, newCount, ideaCount, bugCount] = await Promise.all([
    prisma.studentFeedback.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        type: true,
        subject: true,
        content: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.studentFeedback.count({ where }),
    prisma.studentFeedback.count(),
    prisma.studentFeedback.count({ where: { status: "NEW" } }),
    prisma.studentFeedback.count({ where: { type: "IDEA" } }),
    prisma.studentFeedback.count({ where: { type: "BUG" } }),
  ]);

  return NextResponse.json({
    feedback,
    stats: { total: totalCount, new: newCount, ideas: ideaCount, bugs: bugCount },
    pagination: {
      page,
      pageSize: PAGE_SIZE,
      total: filteredCount,
      totalPages: Math.max(1, Math.ceil(filteredCount / PAGE_SIZE)),
    },
  });
}

export async function PATCH(request: NextRequest) {
  const teacher = await requireTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const feedbackId = typeof body?.feedbackId === "string" ? body.feedbackId.trim() : "";
  if (!feedbackId) {
    return NextResponse.json({ error: "Thiếu mã góp ý" }, { status: 400 });
  }

  const feedback = await prisma.studentFeedback.findUnique({
    where: { id: feedbackId },
    select: { id: true, userId: true, subject: true, status: true },
  });
  if (!feedback) {
    return NextResponse.json({ error: "Không tìm thấy góp ý" }, { status: 404 });
  }

  if (feedback.status !== "NEW") {
    return NextResponse.json({ error: "Góp ý này đã được tiếp nhận trước đó" }, { status: 409 });
  }

  const notificationTitle = "Góp ý của bạn đã được tiếp nhận";
  const notificationBody = feedback.subject
    ? `Cảm ơn bạn đã gửi góp ý “${feedback.subject}”. Chúng mình đã tiếp nhận và đang kiểm tra để xử lý sớm nhất.`
    : "Cảm ơn bạn đã gửi góp ý. Chúng mình đã tiếp nhận và đang kiểm tra để xử lý sớm nhất.";

  const updated = await prisma.$transaction(async (tx) => {
    const claimed = await tx.studentFeedback.updateMany({
      where: { id: feedback.id, status: "NEW" },
      data: { status: "REVIEWED" },
    });
    if (claimed.count !== 1) return null;

    await tx.notification.create({
      data: {
        userId: feedback.userId,
        type: "FEEDBACK_REVIEWED",
        title: notificationTitle,
        body: notificationBody,
        link: "/home/student",
      },
    });

    return tx.studentFeedback.findUnique({
      where: { id: feedback.id },
      select: { id: true, status: true, updatedAt: true },
    });
  });

  if (!updated) {
    return NextResponse.json({ error: "Góp ý này vừa được tiếp nhận bởi quản trị viên khác" }, { status: 409 });
  }

  void sendPushNotification({
    userId: feedback.userId,
    title: notificationTitle,
    body: notificationBody,
    link: "/home/student",
  }).catch((error) => console.error("[push-notification]", error));

  return NextResponse.json({ ok: true, feedback: updated });
}
