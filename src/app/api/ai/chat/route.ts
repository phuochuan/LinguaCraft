import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { AIChatUnavailableError, answerDocumentationQuestion } from "@/lib/ai-chat";
import { prisma } from "@/lib/prisma";

const requestSchema = z.object({
  message: z.string().trim().min(1).max(2_000),
  conversationId: z.string().min(8).max(80).regex(/^[a-zA-Z0-9_-]+$/),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(2_000),
  })).max(8).default([]),
});

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 12;
const rateBuckets = new Map<string, number[]>();

function consumeRateLimit(key: string) {
  const now = Date.now();
  const recent = (rateBuckets.get(key) ?? []).filter((timestamp) => now - timestamp < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  if (rateBuckets.size > 2_000) {
    for (const [bucketKey, timestamps] of rateBuckets) {
      if (timestamps.every((timestamp) => now - timestamp >= RATE_WINDOW_MS)) rateBuckets.delete(bucketKey);
    }
  }
  return true;
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true },
  });
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (!consumeRateLimit(dbUser.id)) {
    return NextResponse.json({ error: "Bạn gửi quá nhanh. Vui lòng thử lại sau một phút." }, { status: 429 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Tin nhắn hoặc lịch sử không hợp lệ" }, { status: 400 });

  try {
    const result = await answerDocumentationQuestion(dbUser, parsed.data.message, parsed.data.history);
    return NextResponse.json({
      conversationId: parsed.data.conversationId,
      answer: result.answer,
      sources: result.sources,
    });
  } catch (error) {
    if (error instanceof AIChatUnavailableError) {
      return NextResponse.json({ error: "LinguaCraft AI tạm thời chưa sẵn sàng. Vui lòng thử lại sau." }, { status: 503 });
    }
    console.error("[LinguaCraft AI] Unexpected chat error", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "Không thể trả lời lúc này." }, { status: 500 });
  }
}
