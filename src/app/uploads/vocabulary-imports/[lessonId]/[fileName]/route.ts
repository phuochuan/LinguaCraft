import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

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
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = await prisma.user.findFirst({ where: { id: session.user.id, enabled: true }, select: { role: true } });
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { lessonId, fileName } = await params;
  if (!SAFE_SEGMENT.test(lessonId) || !SAFE_IMAGE_FILE.test(fileName)) {
    return NextResponse.json({ error: "Ảnh không hợp lệ" }, { status: 400 });
  }

  const lesson = await prisma.lesson.findFirst({
    where: { id: lessonId, ...(user.role === "student" ? { isPublished: true, chapter: { course: { isPublished: true } } } : {}) },
    select: { id: true },
  });
  if (!lesson) return NextResponse.json({ error: "Không tìm thấy bài học hợp lệ" }, { status: 404 });

  try {
    const image = await readFile(
      join(process.cwd(), "public", "uploads", "vocabulary-imports", lessonId, fileName),
    );
    return new NextResponse(image, {
      headers: {
        "Content-Type": CONTENT_TYPES[fileName.split(".").pop() ?? ""] ?? "application/octet-stream",
        "Cache-Control": "private, no-store",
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
