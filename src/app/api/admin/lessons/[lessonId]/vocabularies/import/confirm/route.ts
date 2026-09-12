import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { VocabularyImportValidationError } from "@/lib/vocabulary-import/errors";
import { importLessonVocabularies } from "@/lib/vocabulary-import/vocabulary-import-service";
import { validateConfirmItems } from "@/lib/vocabulary-import/validation";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ lessonId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { lessonId } = await params;
  try {
    const contentLength = Number(req.headers.get("content-length") ?? 0);
    if (contentLength > 20 * 1024 * 1024) {
      return NextResponse.json({ error: "Payload import quá lớn" }, { status: 413 });
    }
    const body = await req.json();
    const items = validateConfirmItems(body?.vocabularies);
    const result = await importLessonVocabularies(lessonId, items);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof VocabularyImportValidationError) {
      const status = error.message === "Lesson không tồn tại" ? 404 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    console.error("[vocabulary-import-confirm]", error);
    return NextResponse.json({ error: "Import vocabulary thất bại; chưa có dữ liệu nào được lưu" }, { status: 500 });
  }
}
