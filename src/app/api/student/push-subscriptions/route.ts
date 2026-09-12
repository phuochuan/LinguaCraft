import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (!token || token.length > 4096) return NextResponse.json({ error: "FCM token không hợp lệ" }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  await prisma.pushSubscription.upsert({
    where: { token },
    create: { userId: user.id, token, userAgent: request.headers.get("user-agent")?.slice(0, 500) },
    update: { userId: user.id, userAgent: request.headers.get("user-agent")?.slice(0, 500) },
  });
  return NextResponse.json({ ok: true });
}
