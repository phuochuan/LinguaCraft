import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { VocabularyImportValidationError } from "@/lib/vocabulary-import/errors";
import { createVocabularyImportJob } from "@/lib/vocabulary-import/job-service";
import { getLessonForVocabularyImport } from "@/lib/vocabulary-import/vocabulary-import-service";
import { validatePdfBuffer, validatePdfUpload } from "@/lib/vocabulary-import/validation";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ lessonId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { lessonId } = await params;
  const lesson = await getLessonForVocabularyImport(lessonId);
  if (!lesson) return NextResponse.json({ error: "Lesson không tồn tại" }, { status: 404 });

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Thiếu file PDF" }, { status: 400 });
    }

    validatePdfUpload(file);
    const buffer = Buffer.from(await file.arrayBuffer());
    validatePdfBuffer(buffer);
    const job = await createVocabularyImportJob({
      lessonId,
      teacherId: teacher.id,
      originalFilename: file.name,
      pdf: buffer,
    });
    const baseUrl = `/api/admin/vocabulary-import/jobs/${job.id}`;

    return NextResponse.json({
      success: true,
      jobId: job.id,
      eventsUrl: `${baseUrl}/events`,
      statusUrl: baseUrl,
      resultUrl: `${baseUrl}/result`,
    }, { status: 202 });
  } catch (error) {
    if (error instanceof VocabularyImportValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[vocabulary-import-preview]", error);
    return NextResponse.json({ error: "Không thể xử lý file PDF" }, { status: 500 });
  }
}
