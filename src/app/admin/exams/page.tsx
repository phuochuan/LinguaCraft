"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type ExamListItem = {
  id: string;
  name: string;
  hskLevel: string;
  createdAt: string;
  revisions: Array<{
    id: string;
    status: string;
    version: number;
    _count: { questions: number; jobs: number };
    jobs: Array<{ progress: number; stage: string; status: string }>;
  }>;
};

export default function AdminExamsPage() {
  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function deleteExam(exam: ExamListItem) {
    if (!window.confirm(`Xóa vĩnh viễn đề “${exam.name}” cùng toàn bộ revision, bài làm và file liên quan?`)) return;
    setDeletingId(exam.id); setError("");
    try {
      const response = await fetch(`/api/admin/exams/${exam.id}`, { method: "DELETE" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Không thể xóa đề");
      setExams((current) => current.filter((item) => item.id !== exam.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setDeletingId(null);
    }
  }

  useEffect(() => {
    fetch("/api/admin/exams", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Không thể tải danh sách đề");
        setExams(payload.exams ?? []);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : String(reason)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">HSK Exam Engine</p>
            <h1 className="mt-1 text-3xl font-extrabold text-on-surface">Đề luyện thi HSK</h1>
          </div>
          <Link href="/admin/exams/new" className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary hover:brightness-110">
            Tạo đề từ PDF + MP3
          </Link>
        </div>

        {error && <div className="mb-4 rounded-xl bg-error-container p-4 text-on-error-container">{error}</div>}
        {loading ? <p className="text-on-surface-variant">Đang tải...</p> : (
          <div className="grid gap-4">
            {exams.map((exam) => {
              const revision = exam.revisions[0];
              const job = revision?.jobs[0];
              return (
                <div key={exam.id} className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 shadow-sm transition hover:border-primary/40">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Link href={`/admin/exams/${exam.id}`} className="text-lg font-extrabold text-on-surface hover:text-primary">{exam.name}</Link>
                      <p className="mt-1 text-sm text-on-surface-variant">{exam.hskLevel} · Revision {revision?.version ?? 1} · {revision?._count.questions ?? 0} câu</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-primary-container px-3 py-1 text-xs font-bold text-on-primary-container">{revision?.status ?? "UPLOADING"}</span>
                      <button type="button" disabled={deletingId === exam.id} onClick={() => void deleteExam(exam)} className="rounded-lg border border-error px-3 py-1.5 text-xs font-bold text-error disabled:opacity-50">{deletingId === exam.id ? "Đang xóa..." : "Xóa đề"}</button>
                    </div>
                  </div>
                  {job && ["QUEUED", "RUNNING", "WAITING_EXTERNAL"].includes(job.status) && (
                    <div className="mt-4">
                      <div className="mb-1 flex justify-between text-xs text-on-surface-variant"><span>{job.stage}</span><span>{job.progress}%</span></div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-container"><div className="h-full bg-primary" style={{ width: `${job.progress}%` }} /></div>
                    </div>
                  )}
                  <Link href={`/admin/exams/${exam.id}`} className="mt-4 inline-flex text-sm font-bold text-primary">Mở chi tiết →</Link>
                </div>
              );
            })}
            {!exams.length && <div className="rounded-2xl border border-dashed border-outline-variant p-10 text-center text-on-surface-variant">Chưa có đề luyện thi.</div>}
          </div>
        )}
      </div>
    </div>
  );
}
