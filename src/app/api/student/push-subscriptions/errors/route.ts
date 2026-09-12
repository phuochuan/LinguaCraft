import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.slice(0, 120) : "unknown";
  const message = typeof body?.message === "string" ? body.message.slice(0, 500) : "Unknown error";
  console.error("[firebase-push-client]", {
    userId: session.user.id,
    code,
    message,
    userAgent: request.headers.get("user-agent")?.slice(0, 300),
  });
  return NextResponse.json({ ok: true });
}
