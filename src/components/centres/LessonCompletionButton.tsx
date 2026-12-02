"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function LessonCompletionButton({ slug, enrollmentId, lessonId, completed, canComplete }: {
  slug: string; enrollmentId: string; lessonId: string; completed: boolean; canComplete: boolean;
}) {
  const router = useRouter();
  const [done, setDone] = useState(completed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function complete() {
    if (done || busy || !canComplete) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/centres/${encodeURIComponent(slug)}/learn/progress`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enrollmentId, lessonId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không cập nhật được tiến độ");
      setDone(true);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không cập nhật được tiến độ");
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-3">
    <button type="button" disabled={done || busy || !canComplete} onClick={() => void complete()}
      className={`min-h-11 rounded-xl px-4 py-2 text-sm font-bold ${done ? "bg-emerald-100 text-emerald-800" : "border border-primary/40 text-primary hover:bg-primary-container/40 disabled:opacity-50"}`}>
      {done ? "✓ Đã hoàn thành" : !canComplete ? "Lớp đã kết thúc" : busy ? "Đang lưu…" : "Đánh dấu hoàn thành"}
    </button>
    {error && <p role="alert" className="mt-2 text-sm text-error">{error}</p>}
  </div>;
}
