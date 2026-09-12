import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { getVocabularyImportJobForTeacher, readVocabularyImportJobResult } from "@/lib/vocabulary-import/job-service";
import { getLessonForVocabularyImport } from "@/lib/vocabulary-import/vocabulary-import-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { jobId } = await params;
  const job = await getVocabularyImportJobForTeacher(jobId, teacher.id);
  if (!job) return NextResponse.json({ error: "Job không tồn tại hoặc đã hết hạn" }, { status: 404 });
  if (job.status === "FAILED") return NextResponse.json({ error: job.error ?? "Xử lý PDF thất bại" }, { status: 422 });
  if (job.status !== "COMPLETED") return NextResponse.json({ error: "Job chưa xử lý xong" }, { status: 409 });

  try {
    const [result, lesson] = await Promise.all([
      readVocabularyImportJobResult(job),
      getLessonForVocabularyImport(job.lessonId),
    ]);
    if (!lesson) return NextResponse.json({ error: "Lesson không tồn tại" }, { status: 404 });
    const lessonItems = new Set(
      lesson.vocabularies.map(({ vocabulary }) => (
        `${vocabulary.contentType}:${vocabulary.hanzi.trim().replace(/\s+/gu, "")}`
      )),
    );
    const vocabularies = result.vocabularies.map((vocabulary) => ({
      ...vocabulary,
      contentType: vocabulary.contentType ?? "WORD",
      duplicate: lessonItems.has(`${vocabulary.contentType ?? "WORD"}:${vocabulary.chinese.trim().replace(/\s+/gu, "")}`),
    }));

    return NextResponse.json({
      success: true,
      summary: {
        total: result.totalPages,
        parsed: vocabularies.length,
        failed: result.errors.length,
        duplicates: vocabularies.filter((vocabulary) => vocabulary.duplicate).length,
      },
      vocabularies,
      errors: result.errors,
    });
  } catch (error) {
    console.error("[vocabulary-import-result]", error);
    return NextResponse.json({ error: "Không thể đọc kết quả preview" }, { status: 500 });
  }
}
