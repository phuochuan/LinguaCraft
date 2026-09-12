"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Option = { key: string; text: string | null; imageAssetId: string | null };
type ExtractedImage = { id: string; sourceId: string; page: number | null; order: number | null; width: number | null; height: number | null; label: string | null; url: string };
type Cue = { id: string; suggestedStartMs: number | null; suggestedEndMs: number | null; verifiedStartMs: number | null; verifiedEndMs: number | null; reviewStatus: string };
type Question = {
  id: string; number: number; questionType: string; questionText: string | null; transcript: string | null;
  explanation: string | null; answerSpec: { value?: unknown } | null; confidence: number | null; reviewStatus: string;
  sourceRefs: { imageAssetIds?: unknown } | null;
  options: Option[]; audioCue: Cue | null; group: { audioCue: Cue | null } | null;
};
type ReviewQuestion = Question & { sectionType: string };
type TranscriptSegment = { id: string; startMs: number; endMs: number; text: string };
type Payload = {
  exam: { name: string; hskLevel: string };
  revision: { id: string; sections: Array<{ type: string; parts: Array<{ title: string; questions: Question[] }> }> };
  sourceAudioUrl: string | null;
  sourceAudioDurationMs: number | null;
  transcriptSegments: TranscriptSegment[];
  extractedImages: ExtractedImage[];
};

function imageAssetIds(sourceRefs: Question["sourceRefs"]): string[] {
  return Array.isArray(sourceRefs?.imageAssetIds)
    ? sourceRefs.imageAssetIds.filter((id): id is string => typeof id === "string")
    : [];
}

function formatMs(value: number | null) {
  if (value == null) return "--:--.---";
  const minutes = Math.floor(value / 60_000);
  const seconds = Math.floor((value % 60_000) / 1000);
  const millis = value % 1000;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

function editableAnswer(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : JSON.stringify(value);
}

function parsedAnswer(type: string, value: string): unknown {
  if (type === "SENTENCE_ORDERING") {
    try { const parsed = JSON.parse(value); if (Array.isArray(parsed)) return parsed; } catch {}
    return value.split(/\s+/gu).filter(Boolean);
  }
  if (type === "MATCHING") {
    try { return JSON.parse(value); } catch { return value; }
  }
  return value;
}

function nextOptionKey(options: Option[]): string {
  const usedKeys = new Set(options.map((option) => option.key.trim().toUpperCase()));
  for (let index = 0; index < 26; index += 1) {
    const key = String.fromCharCode(65 + index);
    if (!usedKeys.has(key)) return key;
  }
  return String(options.length + 1);
}

export default function ExamReviewPage() {
  const { examId } = useParams<{ examId: string }>();
  const [data, setData] = useState<Payload | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState<{ number: string; questionType: string; questionText: string; transcript: string; explanation: string; correctAnswer: string; options: Option[]; questionImageAssetIds: string[]; startMs: string; endMs: string } | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [adjustmentSeconds, setAdjustmentSeconds] = useState("2");
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const response = await fetch(`/api/admin/exams/${examId}?includeImages=1`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Không thể tải draft");
    setData(payload);
    const all = payload.revision?.sections.flatMap((section: Payload["revision"]["sections"][number]) => section.parts.flatMap((part) => part.questions.map((question) => ({ ...question, sectionType: section.type })))) ?? [];
    setSelectedId((current) => current || all[0]?.id || "");
  }, [examId]);

  useEffect(() => { void load().catch((reason) => setError(reason.message)); }, [load]);
  const questions: ReviewQuestion[] = useMemo(
    () => data?.revision.sections.flatMap((section) => section.parts.flatMap((part) => part.questions.map((question) => ({ ...question, sectionType: section.type })))) ?? [],
    [data],
  );
  const selected = useMemo(
    () => questions.find((question) => question.id === selectedId) ?? null,
    [questions, selectedId],
  );
  const cue = selected?.audioCue ?? selected?.group?.audioCue ?? null;
  const startMs = Number(form?.startMs);
  const endMs = Number(form?.endMs);
  const boundaryIsValid = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs;
  const visibleTranscriptSegments = boundaryIsValid
    ? (data?.transcriptSegments ?? []).filter((segment) => segment.endMs > startMs && segment.startMs < endMs)
    : [];

  const stopPreview = useCallback((atEnd = false) => {
    if (stopTimer.current) {
      clearTimeout(stopTimer.current);
      stopTimer.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      if (atEnd && Number.isFinite(Number(form?.endMs))) audioRef.current.currentTime = Number(form?.endMs) / 1000;
    }
    setIsPreviewing(false);
  }, [form?.endMs]);

  useEffect(() => () => {
    if (stopTimer.current) clearTimeout(stopTimer.current);
  }, []);

  useEffect(() => {
    if (!selected) return;
    setForm({
      number: String(selected.number),
      questionType: selected.questionType,
      questionText: selected.questionText ?? "",
      transcript: selected.transcript ?? "",
      explanation: selected.explanation ?? "",
      correctAnswer: editableAnswer(selected.answerSpec?.value),
      options: selected.options.map((option) => ({ ...option, imageAssetId: option.imageAssetId ?? null })),
      questionImageAssetIds: imageAssetIds(selected.sourceRefs),
      startMs: String(cue?.verifiedStartMs ?? cue?.suggestedStartMs ?? ""),
      endMs: String(cue?.verifiedEndMs ?? cue?.suggestedEndMs ?? ""),
    });
    setError(""); setMessage("");
  }, [selected, cue]);

  function preview() {
    if (!audioRef.current || !form) return;
    const start = Number(form.startMs); const end = Number(form.endMs);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      setError("Mốc bắt đầu/kết thúc audio không hợp lệ.");
      return;
    }
    if (isPreviewing) {
      stopPreview();
      return;
    }
    stopPreview();
    audioRef.current.currentTime = start / 1000;
    setError("");
    setIsPreviewing(true);
    void audioRef.current.play().catch((reason) => {
      setIsPreviewing(false);
      setError(reason instanceof Error ? reason.message : "Không thể phát audio.");
    });
    stopTimer.current = setTimeout(() => stopPreview(true), end - start);
  }

  function adjustBoundary(field: "startMs" | "endMs", direction: -1 | 1) {
    if (!form) return;
    const seconds = Number(adjustmentSeconds);
    const start = Number(form.startMs);
    const end = Number(form.endMs);
    if (!Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(start) || !Number.isFinite(end)) {
      setError("Bước chỉnh và mốc audio phải là số hợp lệ.");
      return;
    }
    const delta = Math.round(seconds * 1000) * direction;
    const duration = data?.sourceAudioDurationMs;
    const nextValue = field === "startMs"
      ? Math.max(0, Math.min(start + delta, end - 1))
      : Math.max(start + 1, duration == null ? end + delta : Math.min(end + delta, duration));
    stopPreview();
    setError("");
    setForm({ ...form, [field]: String(nextValue) });
  }

  async function uploadImage(file: File) {
    if (!data) return;
    setImageUploading(true); setError(""); setMessage("");
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("revisionId", data.revision.id);
      const response = await fetch(`/api/admin/exams/${examId}/assets/images`, { method: "POST", body });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Không thể tải ảnh lên");
      const image = payload.image as ExtractedImage;
      setData((current) => current ? { ...current, extractedImages: [...current.extractedImages, image] } : current);
      setMessage("Đã tải ảnh lên. Bạn có thể chọn ảnh này cho câu hoặc đáp án.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setImageUploading(false);
    }
  }

  async function save() {
    if (!selected || !form) return;
    const normalizedKeys = form.options.map((option) => option.key.trim());
    if (normalizedKeys.some((key) => !key)) {
      setError("Mã đáp án không được để trống.");
      return false;
    }
    if (new Set(normalizedKeys).size !== normalizedKeys.length) {
      setError("Mã đáp án không được trùng nhau.");
      return false;
    }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/admin/exams/${examId}/questions/${selected.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          number: Number(form.number),
          questionType: form.questionType,
          questionText: form.questionText || null,
          transcript: form.transcript || null,
          explanation: form.explanation || null,
          correctAnswer: parsedAnswer(form.questionType, form.correctAnswer),
          options: form.options.map((option) => ({ ...option, key: option.key.trim() })),
          questionImageAssetIds: form.questionImageAssetIds,
          audioStartMs: selected.sectionType === "LISTENING" ? Number(form.startMs) : undefined,
          audioEndMs: selected.sectionType === "LISTENING" ? Number(form.endMs) : undefined,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Không thể lưu");
      setMessage("Đã lưu thay đổi."); await load();
      return true;
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); return false; }
    finally { setBusy(false); }
  }

  async function verify() {
    if (!selected) return;
    if (!await save()) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/exams/${examId}/questions/${selected.id}/verify`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Không thể verify");
      setMessage("Câu hỏi đã được verify."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl">
        <Link href={`/admin/exams/${examId}`} className="text-sm font-semibold text-primary">← Tổng quan đề</Link>
        <h1 className="mt-2 text-3xl font-extrabold text-on-surface">Review · {data?.exam.name}</h1>
        <div className="mt-6 grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="max-h-[75vh] overflow-y-auto rounded-2xl bg-surface-container-lowest p-3 shadow-sm">
            {questions.map((question) => <button key={question.id} onClick={() => { stopPreview(); setSelectedId(question.id); }} className={`mb-1 flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm ${selectedId === question.id ? "bg-primary text-on-primary" : "hover:bg-surface-container"}`}><span className="font-bold">Câu {question.number}</span><span className="text-xs">{question.reviewStatus === "VERIFIED" ? "✓" : `${Math.round((question.confidence ?? 0) * 100)}%`}</span></button>)}
          </aside>
          {selected && form && <main className="rounded-2xl bg-surface-container-lowest p-5 shadow-sm sm:p-7">
            <div className="flex justify-between"><h2 className="text-xl font-extrabold text-on-surface">Câu {selected.number}</h2><span className="rounded-full bg-surface-container px-3 py-1 text-xs font-bold">{selected.sectionType}</span></div>
            {data?.sourceAudioUrl && selected.sectionType === "LISTENING" && <section className="mt-6 rounded-xl bg-surface-container p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-on-surface">Audio segment</p>
                  <p className="mt-1 text-xs text-on-surface-variant">Player chỉ phát trong mốc đang chọn.</p>
                </div>
                <label className="flex items-center gap-2 text-xs font-bold">
                  Bước chỉnh
                  <input type="number" min="0.1" max="30" step="0.1" value={adjustmentSeconds} onChange={(event) => setAdjustmentSeconds(event.target.value)} className="w-20 rounded-lg border bg-surface px-2 py-1.5 font-normal" />
                  giây
                </label>
              </div>
              <audio
                ref={audioRef}
                src={data.sourceAudioUrl}
                preload="metadata"
                onTimeUpdate={() => {
                  if (audioRef.current && boundaryIsValid && audioRef.current.currentTime >= endMs / 1000) stopPreview(true);
                }}
                onEnded={() => stopPreview()}
              />
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold">Start ms<input value={form.startMs} onChange={(event) => { stopPreview(); setForm({ ...form, startMs: event.target.value }); }} className="mt-1 w-full rounded-lg border bg-surface px-3 py-2 font-normal" /></label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => adjustBoundary("startMs", -1)} className="rounded-lg border border-outline px-3 py-2 text-xs font-bold">−{adjustmentSeconds || "2"}s</button>
                    <button type="button" onClick={() => adjustBoundary("startMs", 1)} className="rounded-lg border border-outline px-3 py-2 text-xs font-bold">+{adjustmentSeconds || "2"}s</button>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold">End ms<input value={form.endMs} onChange={(event) => { stopPreview(); setForm({ ...form, endMs: event.target.value }); }} className="mt-1 w-full rounded-lg border bg-surface px-3 py-2 font-normal" /></label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => adjustBoundary("endMs", -1)} className="rounded-lg border border-outline px-3 py-2 text-xs font-bold">−{adjustmentSeconds || "2"}s</button>
                    <button type="button" onClick={() => adjustBoundary("endMs", 1)} className="rounded-lg border border-outline px-3 py-2 text-xs font-bold">+{adjustmentSeconds || "2"}s</button>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs text-on-surface-variant">{formatMs(boundaryIsValid ? startMs : null)} → {formatMs(boundaryIsValid ? endMs : null)} · {boundaryIsValid ? `${((endMs - startMs) / 1000).toFixed(1)} giây` : "Mốc chưa hợp lệ"}</p>
              <button type="button" onClick={preview} className="mt-3 rounded-lg border border-primary px-4 py-2 text-sm font-bold text-primary">{isPreviewing ? "■ Dừng Preview" : "▶ Preview Segment"}</button>
              <div className="mt-5 rounded-xl bg-surface-container-lowest p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-bold text-on-surface">Transcript trong segment</p>
                  <span className="text-xs text-on-surface-variant">{visibleTranscriptSegments.length} đoạn</span>
                </div>
                {visibleTranscriptSegments.length > 0
                  ? <div className="mt-3 max-h-80 space-y-3 overflow-y-auto pr-1">{visibleTranscriptSegments.map((segment) => <div key={segment.id} className="grid gap-1 border-b border-outline-variant pb-3 last:border-0 last:pb-0 sm:grid-cols-[150px_minmax(0,1fr)]"><span className="text-xs font-semibold text-primary">{formatMs(segment.startMs)} → {formatMs(segment.endMs)}</span><p className="whitespace-pre-wrap text-sm leading-6 text-on-surface">{segment.text || "(Không có nội dung)"}</p></div>)}</div>
                  : <p className="mt-3 text-sm text-on-surface-variant">Không có transcript STT nằm trong mốc đang chọn.</p>}
              </div>
            </section>}
            <div className="mt-5 grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-bold">Question Number<input type="number" min="1" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} className="mt-1 w-full rounded-xl border bg-surface px-3 py-2 font-normal" /></label>
                <label className="text-sm font-bold">Question Type<select value={form.questionType} onChange={(e) => setForm({ ...form, questionType: e.target.value })} className="mt-1 w-full rounded-xl border bg-surface px-3 py-2 font-normal">{["SINGLE_CHOICE","TRUE_FALSE","IMAGE_CHOICE","FILL_BLANK_CHOICE","FILL_BLANK_TEXT","MATCHING","SENTENCE_ORDERING"].map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
              </div>
              <label className="text-sm font-bold">Question<textarea value={form.questionText} onChange={(e) => setForm({ ...form, questionText: e.target.value })} rows={3} className="mt-1 w-full rounded-xl border bg-surface p-3 font-normal" /></label>
              <section className="rounded-xl border border-outline-variant/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold">Ảnh minh họa chung của câu <span className="font-normal text-on-surface-variant">(không bắt buộc)</span></p>
                    <p className="mt-1 text-xs text-on-surface-variant">Chọn ảnh có sẵn hoặc tải ảnh mới. Không chọn ảnh thì câu vẫn có thể lưu và verify.</p>
                  </div>
                  <label className={`cursor-pointer rounded-lg border border-primary px-3 py-2 text-xs font-bold text-primary ${imageUploading ? "pointer-events-none opacity-50" : ""}`}>
                    {imageUploading ? "Đang tải..." : "↑ Tải ảnh lên"}
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={imageUploading} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void uploadImage(file); }} />
                  </label>
                </div>
                {(data?.extractedImages.length ?? 0) > 0 ? <div className="mt-3 grid max-h-72 grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
                  {data?.extractedImages.map((image) => {
                    const selectedImage = form.questionImageAssetIds.includes(image.id);
                    return <button key={image.id} type="button" onClick={() => setForm({ ...form, questionImageAssetIds: selectedImage ? form.questionImageAssetIds.filter((id) => id !== image.id) : [...form.questionImageAssetIds, image.id] })} className={`rounded-xl border p-2 text-left ${selectedImage ? "border-primary bg-primary-container" : "border-outline-variant/30"}`}>
                      <Image src={image.url} alt={`Ảnh PDF trang ${image.page ?? "?"}`} width={180} height={120} unoptimized className="h-24 w-full rounded-lg bg-white object-contain" />
                      <span className="mt-1 block truncate text-[11px] font-semibold">{image.page == null ? image.label ?? "Ảnh tải lên" : `Trang ${image.page} · ảnh ${(image.order ?? 0) + 1}`}</span>
                    </button>;
                  })}
                </div> : <p className="mt-3 text-sm text-on-surface-variant">Chưa có ảnh. Bạn có thể bỏ qua hoặc tải ảnh mới.</p>}
              </section>
              <label className="text-sm font-bold">Transcript<textarea value={form.transcript} onChange={(e) => setForm({ ...form, transcript: e.target.value })} rows={4} className="mt-1 w-full rounded-xl border bg-surface p-3 font-normal" /></label>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">Các đáp án</p>
                  <p className="mt-1 text-xs text-on-surface-variant">Có thể đổi mã, nội dung, ảnh và thứ tự từng đáp án.</p>
                </div>
                <button type="button" onClick={() => setForm({ ...form, options: [...form.options, { key: nextOptionKey(form.options), text: null, imageAssetId: null }] })} className="rounded-lg border border-primary px-3 py-2 text-xs font-bold text-primary">+ Thêm đáp án</button>
              </div>
              {form.options.map((option, index) => {
                const selectedImage = data?.extractedImages.find((image) => image.id === option.imageAssetId);
                return <div key={`${option.key}-${index}`} className="rounded-xl border border-outline-variant/30 p-3">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <label className="w-24 text-sm font-bold">Mã<input value={option.key} maxLength={8} onChange={(event) => setForm({ ...form, options: form.options.map((item, itemIndex) => itemIndex === index ? { ...item, key: event.target.value.toUpperCase() } : item) })} className="mt-1 w-full rounded-xl border bg-surface px-3 py-2 font-normal" /></label>
                    <div className="flex gap-2">
                      <button type="button" disabled={index === 0} onClick={() => { const options = [...form.options]; [options[index - 1], options[index]] = [options[index], options[index - 1]]; setForm({ ...form, options }); }} className="rounded-lg border border-outline px-3 py-2 text-xs font-bold disabled:opacity-40" aria-label={`Đưa đáp án ${option.key} lên`}>↑ Lên</button>
                      <button type="button" disabled={index === form.options.length - 1} onClick={() => { const options = [...form.options]; [options[index], options[index + 1]] = [options[index + 1], options[index]]; setForm({ ...form, options }); }} className="rounded-lg border border-outline px-3 py-2 text-xs font-bold disabled:opacity-40" aria-label={`Đưa đáp án ${option.key} xuống`}>↓ Xuống</button>
                      <button type="button" onClick={() => setForm({ ...form, options: form.options.filter((_, itemIndex) => itemIndex !== index) })} className="rounded-lg border border-error px-3 py-2 text-xs font-bold text-error">Xóa</button>
                    </div>
                  </div>
                  <label className="mt-3 block text-sm font-bold">Nội dung đáp án<input value={option.text ?? ""} onChange={(e) => setForm({ ...form, options: form.options.map((item, itemIndex) => itemIndex === index ? { ...item, text: e.target.value } : item) })} className="mt-1 w-full rounded-xl border bg-surface px-3 py-2 font-normal" /></label>
                  <div className="mt-2 flex items-center gap-3">
                    {selectedImage && <Image src={selectedImage.url} alt={`Ảnh đáp án ${option.key}`} width={96} height={72} unoptimized className="h-16 w-24 rounded-lg bg-white object-contain" />}
                    <label className="flex-1 text-xs font-bold">Ảnh đáp án (không bắt buộc)<select value={option.imageAssetId ?? ""} onChange={(event) => setForm({ ...form, options: form.options.map((item, itemIndex) => itemIndex === index ? { ...item, imageAssetId: event.target.value || null } : item) })} className="mt-1 w-full rounded-lg border bg-surface px-3 py-2 font-normal"><option value="">Không có ảnh</option>{data?.extractedImages.map((image) => <option key={image.id} value={image.id}>{image.page == null ? image.label ?? "Ảnh tải lên" : `Trang ${image.page} · ảnh ${(image.order ?? 0) + 1}`}</option>)}</select></label>
                  </div>
                </div>;
              })}
              <label className="text-sm font-bold">Correct Answer<input value={form.correctAnswer} onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })} className="mt-1 w-full rounded-xl border bg-surface px-3 py-2 font-normal" /></label>
              <label className="text-sm font-bold">Explanation<textarea value={form.explanation} onChange={(e) => setForm({ ...form, explanation: e.target.value })} rows={3} className="mt-1 w-full rounded-xl border bg-surface p-3 font-normal" /></label>
            </div>
            {error && <div className="mt-4 rounded-xl bg-error-container p-3 text-sm text-on-error-container">{error}</div>}{message && <div className="mt-4 rounded-xl bg-primary-container p-3 text-sm text-on-primary-container">{message}</div>}
            <div className="mt-6 flex gap-3"><button disabled={busy} onClick={save} className="rounded-xl border border-primary px-5 py-3 text-sm font-bold text-primary disabled:opacity-50">Save</button><button disabled={busy} onClick={verify} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary disabled:opacity-50">Verify Question</button></div>
          </main>}
        </div>
      </div>
    </div>
  );
}
