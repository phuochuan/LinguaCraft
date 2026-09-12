import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string; sessionId: string }> },
) {
  const authSession = await auth();
  if (!authSession?.user?.id || authSession.user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { classId, sessionId } = await params;
  const cancellation = await prisma.classSession.findFirst({
    where: {
      id: sessionId,
      classId,
      status: "CANCELLED",
      makeupForSessionId: null,
      class: { isActive: true },
    },
    select: { id: true },
  });
  if (!cancellation) {
    return NextResponse.json({ error: "Không tìm thấy ngày nghỉ" }, { status: 404 });
  }

  await prisma.classSession.delete({ where: { id: cancellation.id } });
  return NextResponse.json({ ok: true });
}
