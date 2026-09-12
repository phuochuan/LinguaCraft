import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const FEEDBACK_TYPES = new Set(["IDEA", "FEEDBACK", "BUG"]);

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const type = typeof body?.type === "string" ? body.type : "";
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const content = typeof body?.content === "string" ? body.content.trim() : "";

  if (!FEEDBACK_TYPES.has(type)) {
    return NextResponse.json({ error: "Bạn chọn lại loại góp ý giúp chúng mình nhé." }, { status: 400 });
  }
  if (subject.length > 120) {
    return NextResponse.json({ error: "Tiêu đề tối đa 120 ký tự thôi nha." }, { status: 400 });
  }
  if (content.length < 10 || content.length > 3000) {
    return NextResponse.json({ error: "Bạn nhập nội dung từ 10 đến 3.000 ký tự giúp chúng mình nhé." }, { status: 400 });
  }

  const recentCount = await prisma.studentFeedback.count({
    where: {
      userId: session.user.id,
      createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
    },
  });
  if (recentCount >= 5) {
    return NextResponse.json(
      { error: "Chúng mình đã nhận khá nhiều góp ý của bạn rồi. Bạn thử lại sau một giờ nhé." },
      { status: 429 },
    );
  }

  const feedback = await prisma.studentFeedback.create({
    data: {
      userId: session.user.id,
      type,
      subject: subject || null,
      content,
    },
    select: { id: true, createdAt: true },
  });

  return NextResponse.json({ ok: true, feedback }, { status: 201 });
}
