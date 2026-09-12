// src/app/api/admin/questions/generate-audio/route.ts

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { generateZhAudioData, getZhAudioObjectKey } from "@/lib/tts";
import { s3Service } from "@/lib/s3-service";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return true;
}

export async function POST(req: NextRequest) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) return NextResponse.json({ error: "Thiếu text" }, { status: 400 });
    if (text.length > 2_000) return NextResponse.json({ error: "Text quá dài" }, { status: 400 });

    const storagePath = getZhAudioObjectKey(text, "sentences");
    if (!storagePath) return NextResponse.json({ error: "Thiếu text" }, { status: 400 });
    if (await s3Service.exists(storagePath)) {
      return NextResponse.json({
        url: await s3Service.getPresignedUrl(storagePath),
        key: storagePath,
        cached: true,
      });
    }

    const generated = await generateZhAudioData(text, "sentences");
    if (!generated) {
      return NextResponse.json({ error: "Không thể generate audio" }, { status: 500 });
    }

    await s3Service.upload({
      key: generated.objectKey,
      body: generated.buffer,
      contentType: generated.contentType,
      cacheControl: "private, max-age=31536000, immutable",
    });

    return NextResponse.json({
      url: await s3Service.getPresignedUrl(generated.objectKey),
      key: generated.objectKey,
      cached: false,
      provider: generated.provider,
    });
  } catch (err) {
    console.error("[generate-audio] failed:", err instanceof Error ? err.message : "Unknown error");
    return NextResponse.json({ error: "Không thể generate audio" }, { status: 500 });
  }
}
