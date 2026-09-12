"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type ExamPayload = { exam: { id: string; name: string; level: string; questionCount: number; sections: Array<{ type: string; title: string; questionCount: number }> }; attempts: Array<{ id: string; status: string; mode: string; score: number | null }> };

export default function ExamStartPage() {
  const { examId } = useParams<{ examId: string }>();
  const router = useRouter();
  const [data, setData] = useState<ExamPayload | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch(`/api/student/exams/${examId}`, { cache: "no-store" }).then(async (response) => { const value = await response.json(); if (!response.ok) throw new Error(value.error); setData(value); }).catch((reason) => setError(reason.message)); }, [examId]);

  async function start(mode: "LEARNING" | "EXAM") {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/student/exams/${examId}/attempts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Không thể bắt đầu");
      router.push(`/home/student/mock-exam/attempts/${payload.attemptId}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); setBusy(false); }
  }

  if (!data) return <div className="p-8 text-on-surface-variant">{error || "Đang tải đề..."}</div>;
  return (
    <div className="min-h-full bg-surface-container px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link href="/home/student/mock-exam" className="text-sm font-bold text-primary">← Danh sách đề</Link>
        <div className="mt-4 rounded-3xl bg-surface-container-lowest p-6 shadow-sm sm:p-8">
          <span className="rounded-full bg-primary-container px-3 py-1 text-xs font-bold text-on-primary-container">{data.exam.level}</span>
          <h1 className="mt-4 text-3xl font-extrabold text-on-surface">{data.exam.name}</h1>
          <p className="mt-2 text-on-surface-variant">{data.exam.questionCount} câu hỏi</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">{data.exam.sections.map((section) => <div key={section.type} className="rounded-xl bg-surface-container p-4"><p className="font-bold text-on-surface">{section.title}</p><p className="text-sm text-on-surface-variant">{section.questionCount} câu</p></div>)}</div>
          {error && <div className="mt-5 rounded-xl bg-error-container p-4 text-on-error-container">{error}</div>}
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <button disabled={busy} onClick={() => start("LEARNING")} className="rounded-2xl border-2 border-primary p-5 text-left disabled:opacity-50"><p className="text-lg font-extrabold text-primary">学习模式</p><p className="mt-1 text-sm text-on-surface-variant">Replay, kiểm tra đáp án và xem transcript.</p></button>
            <button disabled={busy} onClick={() => start("EXAM")} className="rounded-2xl bg-primary p-5 text-left text-on-primary disabled:opacity-50"><p className="text-lg font-extrabold">考试模式</p><p className="mt-1 text-sm opacity-80">Không hiện đáp án trước khi nộp bài.</p></button>
          </div>
        </div>
      </div>
    </div>
  );
}

