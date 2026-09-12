"use client";

import { useEffect, useRef, useState } from "react";
import {
  MAX_VOCABULARY_PDF_SIZE_BYTES,
  LEARNING_ITEM_TYPES,
  type LearningItemTypeValue,
  type ParsedVocabulary,
  type VocabularyImportPageError,
} from "@/lib/vocabulary-import/types";

export interface ImportedVocabularyItem {
  id: string;
  hanzi: string;
  pinyin: string;
  hanViet: string | null;
  meaningVi: string;
  wordType: string | null;
  audioUrl: string | null;
  imageUrls: string[];
  contentType: LearningItemTypeValue;
}

interface PreviewResponse {
  summary: {
    total: number;
    parsed: number;
    failed: number;
    duplicates: number;
  };
  vocabularies: ParsedVocabulary[];
  errors: VocabularyImportPageError[];
}

interface EditableVocabulary extends ParsedVocabulary {
  selected: boolean;
  selectedImageIds: string[];
}

interface ConfirmResponse {
  summary: {
    total: number;
    created: number;
    reused: number;
    skipped: number;
    failed: number;
  };
  vocabularies: ImportedVocabularyItem[];
}

interface JobCreatedResponse {
  jobId: string;
  eventsUrl: string;
  statusUrl: string;
  resultUrl: string;
}

interface JobEvent {
  status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
  stage: string;
  progress: number;
  error: string | null;
}

interface JobStatusResponse {
  job: JobEvent;
}

const STAGE_LABELS: Record<string, string> = {
  queued: "Đang chờ xử lý",
  parsing_pdf: "Đang đọc PDF và ảnh",
  refining_vocabulary: "DeepSeek đang phân đoạn và chuẩn hóa nội dung",
  preparing_preview: "Đang chuẩn bị preview",
  completed: "Đã hoàn tất",
};

const CONTENT_TYPE_LABELS: Record<LearningItemTypeValue, string> = {
  WORD: "Từ",
  PHRASE: "Cụm từ",
  SENTENCE: "Câu",
  GRAMMAR: "Ngữ pháp",
};

function readError(data: unknown, fallback: string): string {
  return data && typeof data === "object" && "error" in data && typeof data.error === "string"
    ? data.error
    : fallback;
}

async function readJson(response: Response, fallback: string): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(response.ok ? fallback : `${fallback} (HTTP ${response.status})`);
  }
}

export function VocabularyPdfImport({
  lessonId,
  onImported,
}: {
  lessonId: string;
  onImported: (vocabularies: ImportedVocabularyItem[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const jobUpdateGenerationRef = useRef(0);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [items, setItems] = useState<EditableVocabulary[]>([]);
  const [parsing, setParsing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConfirmResponse["summary"] | null>(null);
  const [jobProgress, setJobProgress] = useState<{ stage: string; progress: number } | null>(null);

  useEffect(() => () => {
    eventSourceRef.current?.close();
    jobUpdateGenerationRef.current += 1;
  }, []);

  const updateItem = (index: number, patch: Partial<EditableVocabulary>) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  };

  const applyPreview = (parsed: PreviewResponse) => {
    setPreview(parsed);
    setItems(parsed.vocabularies.map((vocabulary) => ({
      ...vocabulary,
      contentType: vocabulary.contentType ?? "WORD",
      selected: !vocabulary.duplicate,
      selectedImageIds: vocabulary.images.map((image) => image.id),
    })));
  };

  const loadJobResult = async (resultUrl: string) => {
    eventSourceRef.current?.close();
    jobUpdateGenerationRef.current += 1;
    try {
      const response = await fetch(resultUrl, { cache: "no-store" });
      const data = await readJson(response, "Không thể tải kết quả preview");
      if (!response.ok) throw new Error(readError(data, "Không thể tải kết quả preview"));
      applyPreview(data as PreviewResponse);
      setJobProgress(null);
    } catch (resultError) {
      setError(resultError instanceof Error ? resultError.message : "Không thể tải kết quả preview");
    } finally {
      setParsing(false);
    }
  };

  const pollJob = async (job: JobCreatedResponse) => {
    eventSourceRef.current?.close();
    const generation = ++jobUpdateGenerationRef.current;

    while (jobUpdateGenerationRef.current === generation) {
      try {
        const response = await fetch(job.statusUrl, { cache: "no-store" });
        const data = await readJson(response, "Không thể đọc trạng thái xử lý PDF");
        if (!response.ok) throw new Error(readError(data, "Không thể đọc trạng thái xử lý PDF"));

        const value = (data as JobStatusResponse).job;
        if (value.status === "COMPLETED") {
          await loadJobResult(job.resultUrl);
          return;
        }
        if (value.status === "FAILED") {
          setError(value.error ?? "Xử lý PDF thất bại");
          setJobProgress(null);
          setParsing(false);
          return;
        }
        setJobProgress({ stage: value.stage, progress: value.progress });
      } catch (pollError) {
        if (jobUpdateGenerationRef.current !== generation) return;
        setError(pollError instanceof Error ? pollError.message : "Không thể đọc trạng thái xử lý PDF");
        setJobProgress(null);
        setParsing(false);
        return;
      }

      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
  };

  const subscribeToJob = (job: JobCreatedResponse) => {
    eventSourceRef.current?.close();
    jobUpdateGenerationRef.current += 1;
    const source = new EventSource(job.eventsUrl);
    eventSourceRef.current = source;

    source.addEventListener("progress", (rawEvent) => {
      const value = JSON.parse((rawEvent as MessageEvent<string>).data) as JobEvent;
      setJobProgress({ stage: value.stage, progress: value.progress });
    });
    source.addEventListener("completed", () => {
      void loadJobResult(job.resultUrl);
    });
    source.addEventListener("failed", (rawEvent) => {
      source.close();
      const value = JSON.parse((rawEvent as MessageEvent<string>).data) as Partial<JobEvent>;
      setError(value.error ?? "Xử lý PDF thất bại");
      setJobProgress(null);
      setParsing(false);
    });
    source.onerror = () => {
      if (eventSourceRef.current !== source) return;
      source.close();
      void pollJob(job);
    };
  };

  const parseFile = async (file: File) => {
    setError(null);
    setResult(null);
    setPreview(null);
    setItems([]);
    setJobProgress(null);
    eventSourceRef.current?.close();
    jobUpdateGenerationRef.current += 1;

    if (file.type !== "application/pdf" || !file.name.toLocaleLowerCase().endsWith(".pdf")) {
      setError("Chỉ hỗ trợ file PDF hợp lệ.");
      return;
    }
    if (file.size > MAX_VOCABULARY_PDF_SIZE_BYTES) {
      setError("File PDF quá lớn. Giới hạn: 20 MB.");
      return;
    }

    setParsing(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch(
        `/api/admin/lessons/${lessonId}/vocabularies/import/preview`,
        { method: "POST", body: formData },
      );
      const data = await readJson(response, "Không thể tạo job phân tích PDF");
      if (!response.ok) throw new Error(readError(data, "Không thể phân tích PDF"));
      setJobProgress({ stage: "queued", progress: 0 });
      subscribeToJob(data as JobCreatedResponse);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Không thể phân tích PDF");
      setParsing(false);
    }
    if (inputRef.current) inputRef.current.value = "";
  };

  const confirmImport = async () => {
    const selectedItems = items.filter((item) => item.selected && !item.duplicate);
    if (selectedItems.length === 0) {
      setError("Hãy chọn ít nhất một nội dung để import.");
      return;
    }

    setError(null);
    setConfirming(true);
    try {
      const response = await fetch(
        `/api/admin/lessons/${lessonId}/vocabularies/import/confirm`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            vocabularies: selectedItems.map((item) => ({
              chinese: item.chinese,
              pinyin: item.pinyin || null,
              meaning: item.meaning || null,
              contentType: item.contentType,
              source: item.source,
              images: item.images.filter((image) => item.selectedImageIds.includes(image.id)),
            })),
          }),
        },
      );
      const data = await readJson(response, "Import vocabulary thất bại");
      if (!response.ok) throw new Error(readError(data, "Import vocabulary thất bại"));

      const confirmed = data as ConfirmResponse;
      onImported(confirmed.vocabularies);
      setResult(confirmed.summary);
      setPreview(null);
      setItems([]);
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : "Import vocabulary thất bại");
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="rounded-xl border border-outline-variant/20 bg-surface-container/40 p-4 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-bold text-on-surface">Import from file</p>
          <p className="text-xs text-on-surface-variant">PDF có text layer · Tối đa 20 MB</p>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={parsing || confirming}
          className="flex items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-sm font-bold text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {parsing ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          ) : (
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>picture_as_pdf</span>
          )}
          {parsing ? "Đang xử lý nền..." : "Chọn file PDF"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          disabled={parsing || confirming}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void parseFile(file);
          }}
        />
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-error/10 px-3 py-2 text-xs text-error">
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>error</span>
          <span>{error}</span>
        </div>
      )}

      {parsing && jobProgress && (
        <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-3">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-primary">
              {STAGE_LABELS[jobProgress.stage] ?? "Đang xử lý PDF"}
            </span>
            <span className="tabular-nums text-on-surface-variant">{jobProgress.progress}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-primary/10">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${Math.max(2, jobProgress.progress)}%` }}
            />
          </div>
          <p className="text-[10px] text-on-surface-variant">
            Bạn có thể giữ tab này mở; kết quả preview sẽ tự hiển thị khi worker hoàn tất.
          </p>
        </div>
      )}

      {result && (
        <div className="rounded-xl bg-secondary/10 px-3 py-2 text-xs text-secondary">
          Đã tạo {result.created}, dùng lại {result.reused}, bỏ qua {result.skipped} nội dung trùng lặp.
        </div>
      )}

      {preview && (
        <div className="space-y-4 border-t border-outline-variant/20 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-on-surface-variant">
              {preview.summary.total} trang · {preview.summary.parsed} nội dung nhận diện · {preview.summary.failed} trang lỗi
              {preview.summary.duplicates > 0 ? ` · ${preview.summary.duplicates} nội dung đã có` : ""}
            </p>
            <button
              type="button"
              onClick={() => {
                setPreview(null);
                setItems([]);
              }}
              disabled={confirming}
              className="text-xs font-semibold text-on-surface-variant hover:text-on-surface"
            >
              Hủy preview
            </button>
          </div>

          {preview.errors.length > 0 && (
            <details className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <summary className="cursor-pointer font-bold">Trang cần kiểm tra ({preview.errors.length})</summary>
              <ul className="mt-2 space-y-1">
                {preview.errors.map((pageError) => (
                  <li key={`${pageError.page}-${pageError.reason}`}>Trang {pageError.page}: {pageError.reason}</li>
                ))}
              </ul>
            </details>
          )}

          <div className="max-h-[34rem] space-y-3 overflow-y-auto pr-1">
            {items.map((item, index) => (
              <div
                key={`${item.source.page}-${index}`}
                className={`rounded-xl border p-3 transition-colors ${
                  item.selected && !item.duplicate
                    ? "border-primary/30 bg-surface-container-lowest"
                    : "border-outline-variant/20 bg-surface-container opacity-70"
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-on-surface">
                    <input
                      type="checkbox"
                      checked={item.selected && !item.duplicate}
                      disabled={item.duplicate || confirming}
                      onChange={(event) => updateItem(index, { selected: event.target.checked })}
                      className="h-4 w-4 accent-primary"
                    />
                    Import từ trang {item.source.page}
                    {item.source.lines && item.source.lines.length > 0 ? ` · dòng ${item.source.lines.join(", ")}` : ""}
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={item.contentType}
                      disabled={confirming || item.duplicate}
                      onChange={(event) => updateItem(index, { contentType: event.target.value as LearningItemTypeValue })}
                      className="rounded-lg border border-outline-variant/30 bg-surface-container-lowest px-2 py-1 text-[11px] font-bold text-on-surface outline-none focus:border-primary disabled:opacity-60"
                      aria-label="Loại nội dung"
                    >
                      {LEARNING_ITEM_TYPES.map((type) => (
                        <option key={type} value={type}>{CONTENT_TYPE_LABELS[type]}</option>
                      ))}
                    </select>
                    <span className="text-[10px] text-on-surface-variant">Tin cậy {Math.round(item.confidence * 100)}%</span>
                    {item.duplicate && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Đã có trong bài</span>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-3">
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-on-surface-variant">Chinese</span>
                    <textarea
                      value={item.chinese}
                      disabled={confirming || item.duplicate}
                      onChange={(event) => updateItem(index, { chinese: event.target.value })}
                      rows={2}
                      className="w-full resize-y rounded-lg border border-outline-variant/30 bg-transparent px-3 py-2 text-lg font-bold chinese-text outline-none focus:border-primary disabled:opacity-60"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-on-surface-variant">Pinyin</span>
                    <textarea
                      value={item.pinyin ?? ""}
                      disabled={confirming || item.duplicate}
                      onChange={(event) => updateItem(index, { pinyin: event.target.value || null })}
                      rows={2}
                      className="w-full resize-y rounded-lg border border-outline-variant/30 bg-transparent px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-60"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-on-surface-variant">Nghĩa tiếng Việt</span>
                    <textarea
                      value={item.meaning ?? ""}
                      disabled={confirming || item.duplicate}
                      onChange={(event) => updateItem(index, { meaning: event.target.value || null })}
                      placeholder="Có thể để trống nếu PDF không cung cấp"
                      rows={2}
                      className="w-full resize-y rounded-lg border border-outline-variant/30 bg-transparent px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-60"
                    />
                  </label>
                </div>

                {item.images.length > 0 && (
                  <div className="mt-3">
                    <p className="mb-2 text-[10px] font-bold uppercase text-on-surface-variant">Ảnh trích xuất</p>
                    <div className="flex flex-wrap gap-2">
                      {item.images.map((image) => {
                        const selected = item.selectedImageIds.includes(image.id);
                        return (
                          <button
                            key={image.id}
                            type="button"
                            disabled={confirming || item.duplicate}
                            onClick={() => updateItem(index, {
                              selectedImageIds: selected
                                ? item.selectedImageIds.filter((id) => id !== image.id)
                                : [...item.selectedImageIds, image.id],
                            })}
                            className={`relative h-24 w-24 overflow-hidden rounded-lg border-2 ${selected ? "border-primary" : "border-transparent opacity-50"}`}
                            title={`${image.width}×${image.height}px`}
                          >
                            <img src={image.dataUrl} alt={`Ảnh từ trang ${image.page}`} className="h-full w-full object-contain bg-white" />
                            <span className={`absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full text-white ${selected ? "bg-primary" : "bg-black/40"}`}>
                              <span className="material-symbols-outlined" style={{ fontSize: 13 }}>{selected ? "check" : "close"}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-outline-variant/20 pt-4">
            <p className="text-xs text-on-surface-variant">
              Đã chọn {items.filter((item) => item.selected && !item.duplicate).length}/{items.length} nội dung
            </p>
            <button
              type="button"
              onClick={() => void confirmImport()}
              disabled={confirming || items.every((item) => !item.selected || item.duplicate)}
              className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {confirming && <span className="h-4 w-4 animate-spin rounded-full border-2 border-on-primary border-t-transparent" />}
              {confirming ? "Đang lưu..." : "Xác nhận Import"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
