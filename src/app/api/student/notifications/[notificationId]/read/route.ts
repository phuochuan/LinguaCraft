import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  _request: Request,
  { params }: { params: Promise<{ notificationId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { notificationId } = await params;
  await prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId: session.user.id,
      read: false,
    },
    data: { read: true },
  });

  return NextResponse.json({ ok: true });
}
