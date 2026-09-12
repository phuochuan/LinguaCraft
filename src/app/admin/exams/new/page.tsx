"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type UploadKind = "SOURCE_PDF" | "SOURCE_AUDIO";

async function jsonRequest(url: string, init: RequestInit) {
  const response = await fetch(url, init);
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Yêu cầu thất bại");
  return payload;
}

export default function CreateExamPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [level, setLevel] = useState("HSK3");
  const [pdf, setPdf] = useState<File | null>(null);
  const [audio, setAudio] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function uploadSource(examId: string, revisionId: string, file: File, kind: UploadKind) {
    const intent = await jsonRequest(`/api/admin/exams/${examId}/assets/upload-intent`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revisionId, kind, filename: file.name, mimeType: file.type, sizeBytes: file.size }),
    });
    const upload = await fetch(intent.uploadUrl, { method: "PUT", headers: intent.headers, body: file });
    if (!upload.ok) throw new Error(`Upload ${kind === "SOURCE_PDF" ? "PDF" : "audio"} lên S3 thất bại`);
    return intent.assetId as string;
  }

  async function submit() {
    if (!name.trim() || !pdf || !audio) {
      setError("Vui lòng nhập tên đề và chọn đủ PDF, MP3.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      setStatus("Đang tạo draft...");
      const created = await jsonRequest("/api/admin/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, level }),
      });
      setStatus("Đang upload PDF và audio vào private S3...");
      const [pdfAssetId, audioAssetId] = await Promise.all([
        uploadSource(created.examId, created.revisionId, pdf, "SOURCE_PDF"),
        uploadSource(created.examId, created.revisionId, audio, "SOURCE_AUDIO"),
      ]);
      setStatus("Đang đưa đề vào hàng đợi xử lý...");
      await jsonRequest(`/api/admin/exams/${created.examId}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revisionId: created.revisionId, pdfAssetId, audioAssetId }),
      });
      router.push(`/admin/exams/${created.examId}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setStatus("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-3xl rounded-3xl border border-outline-variant/20 bg-surface-container-lowest p-6 shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Import Exam</p>
        <h1 className="mt-2 text-3xl font-extrabold text-on-surface">Create HSK Exam</h1>
        <p className="mt-2 text-sm text-on-surface-variant">Original MP3 sẽ được giữ nguyên trên private S3 và không bị overwrite.</p>

        <div className="mt-8 grid gap-5">
          <label className="grid gap-2 text-sm font-bold text-on-surface">Tên đề
            <input value={name} disabled={loading} onChange={(event) => setName(event.target.value)} placeholder="HSK3 Mock Test 01" className="rounded-xl border border-outline-variant/40 bg-surface px-4 py-3 font-normal outline-none focus:border-primary" />
          </label>
          <label className="grid gap-2 text-sm font-bold text-on-surface">Trình độ
            <select value={level} disabled={loading} onChange={(event) => setLevel(event.target.value)} className="rounded-xl border border-outline-variant/40 bg-surface px-4 py-3 font-normal outline-none focus:border-primary">
              {[1, 2, 3, 4, 5, 6].map((item) => <option key={item} value={`HSK${item}`}>HSK {item}</option>)}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-bold text-on-surface">Question PDF
            <input type="file" accept="application/pdf,.pdf" disabled={loading} onChange={(event) => setPdf(event.target.files?.[0] ?? null)} className="rounded-xl border border-outline-variant/40 bg-surface p-3 font-normal" />
          </label>
          <label className="grid gap-2 text-sm font-bold text-on-surface">Listening Audio
            <input type="file" accept="audio/mpeg,audio/wav,audio/mp4,.mp3,.wav,.m4a" disabled={loading} onChange={(event) => setAudio(event.target.files?.[0] ?? null)} className="rounded-xl border border-outline-variant/40 bg-surface p-3 font-normal" />
          </label>
        </div>
        {status && <div className="mt-5 rounded-xl bg-primary-container p-4 text-sm font-semibold text-on-primary-container">{status}</div>}
        {error && <div className="mt-5 rounded-xl bg-error-container p-4 text-sm font-semibold text-on-error-container">{error}</div>}
        <button type="button" disabled={loading} onClick={submit} className="mt-7 w-full rounded-xl bg-primary px-5 py-3.5 font-bold text-on-primary disabled:cursor-not-allowed disabled:opacity-50">
          {loading ? "Đang xử lý upload..." : "Import & Process"}
        </button>
      </div>
    </div>
  );
}
