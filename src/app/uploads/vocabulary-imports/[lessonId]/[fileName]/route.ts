import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const SAFE_SEGMENT = /^[a-zA-Z0-9_-]+$/u;
const SAFE_IMAGE_FILE = /^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/u;
const CONTENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ lessonId: string; fileName: string }> },
) {
  const { lessonId, fileName } = await params;
  if (!SAFE_SEGMENT.test(lessonId) || !SAFE_IMAGE_FILE.test(fileName)) {
    return NextResponse.json({ error: "Ảnh không hợp lệ" }, { status: 400 });
  }

  try {
    const image = await readFile(
      join(process.cwd(), "public", "uploads", "vocabulary-imports", lessonId, fileName),
    );
    return new NextResponse(image, {
      headers: {
        "Content-Type": CONTENT_TYPES[fileName.split(".").pop() ?? ""] ?? "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "ENOENT") {
      return NextResponse.json({ error: "Không tìm thấy ảnh" }, { status: 404 });
    }
    console.error("[vocabulary-import-image]", error);
    return NextResponse.json({ error: "Không thể đọc ảnh" }, { status: 500 });
  }
}
