"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Exam = { id: string; name: string; level: string; questionCount: number; latestAttempt: { id: string; status: string; score: number | null } | null };

export default function MockExamPage() {
  const [level, setLevel] = useState<string | null>(null);
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/student/exams", { cache: "no-store" })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error); setExams(data.exams ?? []); setLevel(data.eligibleLevel ?? null); })
      .catch((reason) => setError(reason instanceof Error ? reason.message : String(reason)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-full bg-surface-container px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">模拟考试</p>
        <h1 className="mt-2 text-3xl font-extrabold text-on-surface">Luyện đề HSK</h1>
        <p className="mt-2 text-on-surface-variant">Luyện 听力 · 阅读 · 书写 theo đề đã được giáo viên kiểm duyệt.</p>
        {level && <div className="mt-6 inline-flex rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary">Cấp lớp hiện tại: {level.replace("HSK", "HSK ")}</div>}
        {error && <div className="mt-5 rounded-xl bg-error-container p-4 text-on-error-container">{error}</div>}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {loading ? <p className="text-on-surface-variant">Đang tải đề...</p> : exams.map((exam) => (
            <div key={exam.id} className="rounded-3xl border border-outline-variant/20 bg-surface-container-lowest p-6 shadow-sm">
              <span className="rounded-full bg-primary-container px-3 py-1 text-xs font-bold text-on-primary-container">{exam.level}</span>
              <h2 className="mt-4 text-xl font-extrabold text-on-surface">{exam.name}</h2>
              <p className="mt-2 text-sm text-on-surface-variant">{exam.questionCount} câu · 听力 · 阅读 · 书写</p>
              {exam.latestAttempt?.status === "SUBMITTED" && <p className="mt-3 text-sm font-bold text-primary">Điểm gần nhất: {exam.latestAttempt.score}%</p>}
              {exam.latestAttempt?.status === "IN_PROGRESS" && <p className="mt-3 text-sm font-bold text-tertiary">Đang làm</p>}
              <Link href={`/home/student/mock-exam/${exam.id}`} className="mt-5 inline-flex rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary">{exam.latestAttempt?.status === "IN_PROGRESS" ? "Tiếp tục" : "Bắt đầu"}</Link>
            </div>
          ))}
          {!loading && exams.length === 0 && <div className="col-span-full rounded-2xl border border-dashed border-outline-variant p-10 text-center text-on-surface-variant">{level ? `Chưa có đề ${level.replace("HSK", "HSK ")} được publish.` : "Bạn chưa tham gia lớp HSK đang hoạt động có gắn khóa học."}</div>}
        </div>
      </div>
    </div>
  );
}
