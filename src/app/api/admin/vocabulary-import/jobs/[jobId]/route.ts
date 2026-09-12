import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { getVocabularyImportJobForTeacher, toVocabularyImportJobEvent } from "@/lib/vocabulary-import/job-service";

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
  return NextResponse.json(
    { job: toVocabularyImportJobEvent(job) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
