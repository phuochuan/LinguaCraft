"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type Job = { id: string; status: string; stage: string; progress: number; errorMessage?: string | null; error?: string | null };
type Revision = {
  id: string;
  version: number;
  status: string;
  failureMessage: string | null;
  jobs: Job[];
  sections: Array<{ type: string; parts: Array<{ questions: Array<{ reviewStatus: string }> }> }>;
};
type Payload = { exam: { id: string; name: string; hskLevel: string }; revision: Revision | null };

export default function ExamDetailPage() {
  const { examId } = useParams<{ examId: string }>();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/admin/exams/${examId}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Không thể tải đề");
    setData(payload);
  }, [examId]);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try { if (active) await load(); } catch (reason) { if (active) setError(reason instanceof Error ? reason.message : String(reason)); }
      if (active) setTimeout(poll, 3_000);
    };
    void poll();
    return () => { active = false; };
  }, [load]);

  async function action(path: string) {
    if (!data?.revision) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(path, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Thao tác thất bại");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }

  if (!data) return <div className="p-8 text-on-surface-variant">Đang tải đề...</div>;
  const revision = data.revision;
  const questions = revision?.sections.flatMap((section) => section.parts.flatMap((part) => part.questions)) ?? [];
  const verified = questions.filter((question) => question.reviewStatus === "VERIFIED").length;
  const latestJob = revision?.jobs[0];

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link href="/admin/exams" className="text-sm font-semibold text-primary">← Danh sách đề</Link>
            <h1 className="mt-2 text-3xl font-extrabold text-on-surface">{data.exam.name}</h1>
            <p className="mt-1 text-on-surface-variant">{data.exam.hskLevel} · Revision {revision?.version}</p>
          </div>
          <span className="rounded-full bg-primary-container px-4 py-2 text-sm font-bold text-on-primary-container">{revision?.status}</span>
        </div>
        {error && <div className="mb-5 rounded-xl bg-error-container p-4 text-on-error-container">{error}</div>}

        {latestJob && ["QUEUED", "RUNNING", "WAITING_EXTERNAL"].includes(latestJob.status) && (
          <div className="mb-6 rounded-2xl border border-primary/20 bg-primary-container/30 p-5">
            <div className="flex justify-between text-sm font-bold text-on-surface"><span>{latestJob.stage}</span><span>{latestJob.progress}%</span></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-container"><div className="h-full bg-primary transition-all" style={{ width: `${latestJob.progress}%` }} /></div>
            <p className="mt-3 text-sm text-on-surface-variant">Worker đang xử lý nền. Có thể rời trang và quay lại sau.</p>
          </div>
        )}
        {(revision?.status === "FAILED" || latestJob?.status === "FAILED") && (
          <div className="mb-6 rounded-2xl bg-error-container p-5 text-on-error-container">
            <p className="font-bold">Import thất bại</p><p className="mt-1 text-sm">{revision?.failureMessage || latestJob?.errorMessage || latestJob?.error}</p>
            {latestJob && <button disabled={busy} onClick={() => action(`/api/admin/exam-jobs/${latestJob.id}`)} className="mt-3 rounded-lg bg-error px-4 py-2 text-sm font-bold text-on-error">Retry job</button>}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-surface-container-lowest p-5 shadow-sm"><p className="text-sm text-on-surface-variant">Questions</p><p className="mt-1 text-3xl font-extrabold text-on-surface">{questions.length}</p></div>
          <div className="rounded-2xl bg-surface-container-lowest p-5 shadow-sm"><p className="text-sm text-on-surface-variant">Verified</p><p className="mt-1 text-3xl font-extrabold text-on-surface">{verified}</p></div>
          <div className="rounded-2xl bg-surface-container-lowest p-5 shadow-sm"><p className="text-sm text-on-surface-variant">Needs Review</p><p className="mt-1 text-3xl font-extrabold text-on-surface">{questions.length - verified}</p></div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          {revision?.status === "READY_FOR_REVIEW" && <Link href={`/admin/exams/${examId}/review`} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary">Review Exam</Link>}
          {revision?.status === "READY_FOR_REVIEW" && <button disabled={busy} onClick={() => action(`/api/admin/exams/${examId}/revisions/${revision.id}/verify`)} className="rounded-xl border border-primary px-5 py-3 text-sm font-bold text-primary disabled:opacity-50">Verify Exam & Generate Audio</button>}
          {revision?.status === "READY_TO_PREVIEW" && <Link href={`/admin/exams/${examId}/preview`} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary">Preview as Student</Link>}
          {revision?.status === "READY_TO_PREVIEW" && <button disabled={busy} onClick={() => action(`/api/admin/exams/${examId}/revisions/${revision.id}/publish`)} className="rounded-xl border border-primary px-5 py-3 text-sm font-bold text-primary disabled:opacity-50">Publish</button>}
          {revision?.status === "PUBLISHED" && <Link href={`/home/student/mock-exam/${examId}`} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary">Open Published Exam</Link>}
        </div>

        <div className="mt-8 grid gap-4">
          {revision?.sections.map((section) => {
            const count = section.parts.reduce((total, part) => total + part.questions.length, 0);
            return <div key={section.type} className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5"><div className="flex justify-between"><h2 className="font-extrabold text-on-surface">{section.type}</h2><span className="text-sm text-on-surface-variant">{count} câu</span></div></div>;
          })}
        </div>
      </div>
    </div>
  );
}
