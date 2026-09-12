import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ensureVocabularyAudio } from "@/lib/vocabulary-audio";
import { isManagedMediaKey, resolveMediaUrl } from "@/lib/media-storage";

export const runtime = "nodejs";

const LOCAL_AUDIO_PREFIX = "/audio/zh/";

async function isAuthenticated() {
  const session = await auth();
  return Boolean(session?.user?.id);
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ vocabId: string }> },
) {
  if (!await isAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { vocabId } = await params;
  try {
    const result = await ensureVocabularyAudio(vocabId);
    const url = await resolveMediaUrl(result.url);
    return NextResponse.json({
      ...result,
      url,
      playbackUrl: result.url.startsWith(LOCAL_AUDIO_PREFIX)
        ? `/api/vocabulary/${vocabId}/audio`
        : url,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "VOCABULARY_NOT_FOUND") {
      return NextResponse.json({ error: "Không tìm thấy từ vựng" }, { status: 404 });
    }
    console.error("[vocabulary-audio]", error);
    return NextResponse.json({ error: "Không thể tạo audio phát âm" }, { status: 502 });
  }
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ vocabId: string }> },
) {
  if (!await isAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { vocabId } = await params;
  const vocabulary = await prisma.vocabulary.findUnique({
    where: { id: vocabId },
    select: { audioUrl: true },
  });
  if (vocabulary?.audioUrl && isManagedMediaKey(vocabulary.audioUrl)) {
    const url = await resolveMediaUrl(vocabulary.audioUrl);
    if (!url) return NextResponse.json({ error: "Không tìm thấy audio" }, { status: 404 });
    return NextResponse.redirect(url);
  }
  if (!vocabulary?.audioUrl?.startsWith(LOCAL_AUDIO_PREFIX)) {
    return NextResponse.json({ error: "Audio chưa có trong cache local" }, { status: 404 });
  }

  const fileName = vocabulary.audioUrl.slice(LOCAL_AUDIO_PREFIX.length);
  if (!fileName || basename(fileName) !== fileName || !fileName.endsWith(".mp3")) {
    return NextResponse.json({ error: "Đường dẫn audio không hợp lệ" }, { status: 400 });
  }

  try {
    const audio = await readFile(join(process.cwd(), "public", "audio", "zh", fileName));
    return new NextResponse(audio, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "ENOENT") {
      return NextResponse.json({ error: "Không tìm thấy file audio" }, { status: 404 });
    }
    console.error("[vocabulary-audio-file]", error);
    return NextResponse.json({ error: "Không thể đọc audio" }, { status: 500 });
  }
}
