"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { VocabularyAudioButton } from "@/components/VocabularyAudioButton";
import type { LearningItemTypeValue } from "@/lib/vocabulary-import/types";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Vocab {
  id: string;
  hanzi: string;
  pinyin: string;
  hanViet: string | null;
  meaningVi: string;
  exampleSentence: string | null;
  exampleVi: string | null;
  hskLevel: string;
  contentType: LearningItemTypeValue;
  wordType: string | null;
  audioUrl: string | null;
  imageUrls: string[];
  aiQuestionCount?: number;
}

type EditableVocabularyImage = {
  id: string;
  url: string;
  file?: File;
};

const HSK_LEVELS = ["HSK1","HSK2","HSK3","HSK4","HSK5","HSK6"];

const CONTENT_TYPES: Array<{ value: LearningItemTypeValue; label: string }> = [
  { value: "WORD", label: "Từ" },
  { value: "PHRASE", label: "Cụm từ" },
  { value: "SENTENCE", label: "Câu" },
  { value: "GRAMMAR", label: "Ngữ pháp" },
];

const WORD_TYPES = [
  "Động từ","Danh từ","Tính từ","Đại từ",
  "Phó từ","Giới từ","Liên từ","Trợ từ","Số từ","Lượng từ",
];

const TYPE_COLORS: Record<string, string> = {
  "Động từ":  "bg-blue-100 text-blue-700",
  "Danh từ":  "bg-green-100 text-green-700",
  "Tính từ":  "bg-orange-100 text-orange-700",
  "Đại từ":   "bg-purple-100 text-purple-700",
  "Phó từ":   "bg-pink-100 text-pink-700",
  "Trợ từ":   "bg-teal-100 text-teal-700",
};

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse bg-surface-container rounded-xl ${className}`} />;
}

// ─── Add / Edit Modal ─────────────────────────────────────────────────────────
function VocabModal({
  initial,
  onClose,
  onSaved,
}: {
  initial?: Vocab | null;
  onClose: () => void;
  onSaved: (vocab: Vocab) => void;
}) {
  const isEdit = !!initial;
  const [form, setForm] = useState({
    hanzi:           initial?.hanzi           ?? "",
    pinyin:          initial?.pinyin          ?? "",
    hanViet:         initial?.hanViet         ?? "",
    meaningVi:       initial?.meaningVi       ?? "",
    exampleSentence: initial?.exampleSentence ?? "",
    exampleVi:       initial?.exampleVi       ?? "",
    hskLevel:        initial?.hskLevel        ?? "HSK1",
    contentType:     initial?.contentType     ?? "WORD",
    wordType:        initial?.wordType        ?? "Danh từ",
  });
  const [saving, setSaving] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [error,  setError]  = useState("");
  const [images, setImages] = useState<EditableVocabularyImage[]>(
    (initial?.imageUrls ?? []).map((url) => ({ id: url, url })),
  );
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef(new Set<string>());

  useEffect(() => () => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
  }, []);

  const f = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }));

  const handleSubmit = async () => {
    if (!form.hanzi || !form.pinyin || !form.meaningVi) {
      setError("Vui lòng điền Chữ Hán, Pinyin và Nghĩa tiếng Việt");
      return;
    }
    setSaving(true);
    setError("");
    const newlyUploadedUrls: string[] = [];
    try {
      setUploadingImages(images.some((image) => image.file));
      const imageUrls = await Promise.all(images.map(async (image) => {
        if (!image.file) return image.url;
        const formData = new FormData();
        formData.append("file", image.file);
        formData.append("chineseText", form.hanzi);
        const response = await fetch("/api/admin/vocabulary/images", {
          method: "POST",
          body: formData,
        });
        const data = await response.json();
        if (!response.ok || !data.url) throw new Error(data.error || "Không thể upload ảnh");
        newlyUploadedUrls.push(data.url);
        return data.url as string;
      }));

      const url = isEdit ? `/api/admin/vocabulary/${initial!.id}` : "/api/admin/vocabulary";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, imageUrls }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lỗi khi lưu từ vựng");
      onSaved({
        ...data.vocab,
        imageUrls: data.vocab.imageUrls ?? imageUrls,
        aiQuestionCount: initial?.aiQuestionCount ?? 0,
      });
      onClose();
    } catch (cause) {
      if (newlyUploadedUrls.length > 0) {
        await fetch("/api/admin/vocabulary/images", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ urls: newlyUploadedUrls }),
        });
      }
      setError(cause instanceof Error ? cause.message : "Lỗi khi lưu từ vựng");
    } finally {
      setUploadingImages(false);
      setSaving(false);
    }
  };

  const addImages = (files: FileList | null) => {
    if (!files) return;
    const available = 6 - images.length;
    const selected = Array.from(files).slice(0, available);
    const invalid = selected.find((file) =>
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024
    );
    if (invalid) {
      setError("Chỉ hỗ trợ PNG, JPEG, WebP; mỗi ảnh tối đa 5 MB");
      return;
    }
    const additions = selected.map((file) => {
      const url = URL.createObjectURL(file);
      objectUrlsRef.current.add(url);
      return {
        id: `${file.name}-${file.size}-${file.lastModified}`,
        url,
        file,
      };
    });
    setImages((current) => [
      ...current,
      ...additions,
    ]);
  };

  const removeImage = (id: string) => {
    setImages((current) => {
      const removed = current.find((image) => image.id === id);
      if (removed?.file) {
        URL.revokeObjectURL(removed.url);
        objectUrlsRef.current.delete(removed.url);
      }
      return current.filter((image) => image.id !== id);
    });
  };

  const makePrimary = (id: string) => {
    setImages((current) => {
      const selected = current.find((image) => image.id === id);
      return selected ? [selected, ...current.filter((image) => image.id !== id)] : current;
    });
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-surface-container-lowest rounded-2xl shadow-2xl w-full max-w-2xl border border-outline-variant/20 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/10 sticky top-0 bg-surface-container-lowest">
          <h2 className="font-bold text-on-surface">
            {isEdit ? "Chỉnh sửa từ vựng" : "Thêm từ vựng mới"}
          </h2>
          <button onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-container transition-colors">
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {error && (
            <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg border border-error/20">{error}</p>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                Hình minh họa <span className="normal-case font-normal">({images.length}/6)</span>
              </label>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                disabled={images.length >= 6 || saving}
                className="inline-flex items-center gap-1 text-xs font-bold text-primary disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[16px]">add_photo_alternate</span>
                Thêm ảnh
              </button>
            </div>
            <input
              ref={imageInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                addImages(event.target.files);
                event.target.value = "";
              }}
            />
            {images.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {images.map((image, index) => (
                  <div key={image.id} className="relative group rounded-xl overflow-hidden border border-outline-variant/30 bg-surface-container aspect-[4/3]">
                    <img src={image.url} alt={`Ảnh từ vựng ${index + 1}`} className="w-full h-full object-cover" />
                    {index === 0 && (
                      <span className="absolute top-2 left-2 px-2 py-1 rounded-lg bg-primary text-on-primary text-[10px] font-bold">
                        Ảnh chính
                      </span>
                    )}
                    <div className="absolute inset-x-0 bottom-0 p-2 flex justify-end gap-1 bg-gradient-to-t from-black/70 to-transparent">
                      {index > 0 && (
                        <button type="button" onClick={() => makePrimary(image.id)}
                          className="px-2 py-1 rounded-md bg-white/90 text-[10px] font-bold text-gray-800">
                          Đặt làm chính
                        </button>
                      )}
                      <button type="button" onClick={() => removeImage(image.id)}
                        className="w-7 h-7 rounded-md bg-red-600 text-white flex items-center justify-center">
                        <span className="material-symbols-outlined text-[15px]">delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <button type="button" onClick={() => imageInputRef.current?.click()}
                className="w-full border-2 border-dashed border-outline-variant/30 rounded-xl py-6 text-sm text-on-surface-variant hover:border-primary hover:text-primary transition-colors">
                Chọn ảnh minh họa từ máy
              </button>
            )}
            <p className="mt-2 text-[11px] text-on-surface-variant/70">Ảnh đầu tiên sẽ được hiển thị làm ảnh chính. PNG, JPEG hoặc WebP, tối đa 5 MB/ảnh.</p>
          </div>

          {/* Hanzi + Pinyin */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5 block">
                Chữ Hán <span className="text-error">*</span>
              </label>
              <input value={form.hanzi} onChange={f("hanzi")}
                className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 chinese-text text-2xl outline-none focus:border-primary transition-colors font-bold"
                placeholder="学习" />
            </div>
            <div>
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5 block">
                Pinyin <span className="text-error">*</span>
              </label>
              <input value={form.pinyin} onChange={f("pinyin")}
                className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary transition-colors"
                placeholder="xuéxí" />
            </div>
          </div>

          {/* Hán Việt + Nghĩa */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5 block">
                Âm Hán Việt
              </label>
              <input value={form.hanViet} onChange={f("hanViet")}
                className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary transition-colors"
                placeholder="Học tập" />
            </div>
            <div>
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5 block">
                Nghĩa tiếng Việt <span className="text-error">*</span>
              </label>
              <input value={form.meaningVi} onChange={f("meaningVi")}
                className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary transition-colors"
                placeholder="Học tập, học hỏi" />
            </div>
          </div>

          {/* HSK + Loại nội dung + Loại từ */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5 block">Cấp độ HSK</label>
              <select value={form.hskLevel} onChange={f("hskLevel")}
                className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary transition-colors">
                {HSK_LEVELS.map(h => <option key={h} value={h}>{h}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5 block">Loại nội dung</label>
              <select value={form.contentType} onChange={f("contentType")}
                className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary transition-colors">
                {CONTENT_TYPES.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5 block">Loại từ</label>
              <select value={form.wordType} onChange={f("wordType")}
                className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary transition-colors">
                {WORD_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          {/* Ví dụ */}
          <div>
            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5 block">
              Ví dụ câu (tiếng Trung)
            </label>
            <input value={form.exampleSentence} onChange={f("exampleSentence")}
              className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 chinese-text text-sm outline-none focus:border-primary transition-colors"
              placeholder="我每天学习汉语。" />
          </div>

          <div>
            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5 block">
              Dịch ví dụ (tiếng Việt)
            </label>
            <input value={form.exampleVi} onChange={f("exampleVi")}
              className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary transition-colors"
              placeholder="Tôi học tiếng Trung mỗi ngày." />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-outline-variant/10 flex justify-end gap-3 sticky bottom-0 bg-surface-container-lowest">
          <button onClick={onClose}
            className="px-5 py-2.5 border border-outline-variant/40 rounded-xl text-sm font-bold text-on-surface hover:bg-surface-container transition-all">
            Hủy
          </button>
          <button onClick={handleSubmit} disabled={saving}
            className="px-5 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-bold disabled:opacity-50 hover:brightness-110 transition-all flex items-center gap-2">
            {saving ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                {uploadingImages ? "Đang tải ảnh..." : "Đang lưu..."}
              </>
            ) : (
              <>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  {isEdit ? "save" : "add"}
                </span>
                {isEdit ? "Lưu thay đổi" : "Thêm từ mới"}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Vocab row ────────────────────────────────────────────────────────────────
function VocabRow({
  vocab, selected,
  onSelect, onEdit, onDelete, onGenerate,
}: {
  vocab: Vocab;
  selected: boolean;
  onSelect: (id: string) => void;
  onEdit: (v: Vocab) => void;
  onDelete: (id: string) => void;
  onGenerate: (v: Vocab) => void;
}) {
  return (
    <tr className={`border-b border-outline-variant/10 hover:bg-surface-container/50 transition-colors
      ${selected ? "bg-primary/5" : ""}`}>
      {/* Checkbox */}
      <td className="px-4 py-3 w-10">
        <input type="checkbox" checked={selected} onChange={() => onSelect(vocab.id)}
          className="w-4 h-4 rounded accent-primary cursor-pointer" />
      </td>

      {/* Hanzi + type */}
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          {vocab.imageUrls?.[0] && (
            <img
              src={vocab.imageUrls[0]}
              alt={`Minh hoạ ${vocab.hanzi}`}
              className="w-12 h-12 rounded-xl object-cover border border-outline-variant/20 bg-surface-container"
            />
          )}
          <span className="text-2xl chinese-text font-bold text-on-surface leading-none">{vocab.hanzi}</span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
            {CONTENT_TYPES.find((type) => type.value === vocab.contentType)?.label ?? "Từ"}
          </span>
          {vocab.wordType && (
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${TYPE_COLORS[vocab.wordType] ?? "bg-surface-container text-on-surface-variant"}`}>
              {vocab.wordType}
            </span>
          )}
        </div>
        {vocab.hanViet && (
          <p className="text-xs text-on-surface-variant/60 italic mt-0.5">{vocab.hanViet}</p>
        )}
      </td>

      {/* Pinyin */}
      <td className="px-4 py-3">
        <span className="text-sm font-medium text-primary">{vocab.pinyin}</span>
      </td>

      {/* Nghĩa */}
      <td className="px-4 py-3">
        <p className="text-sm text-on-surface">{vocab.meaningVi}</p>
        {vocab.exampleSentence && (
          <p className="text-xs text-on-surface-variant/60 chinese-text mt-0.5 truncate max-w-[200px]">
            {vocab.exampleSentence}
          </p>
        )}
      </td>

      {/* Cấp độ */}
      <td className="px-4 py-3">
        <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-surface-container text-on-surface-variant">
          {vocab.hskLevel}
        </span>
      </td>

      {/* Audio */}
      <td className="px-4 py-3">
        <VocabularyAudioButton vocabularyId={vocab.id} initialAudioUrl={vocab.audioUrl} />
      </td>

      {/* AI Quiz status */}
      <td className="px-4 py-3">
        {vocab.aiQuestionCount && vocab.aiQuestionCount > 0 ? (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-purple-100 text-purple-700">
              <span className="material-symbols-outlined" style={{ fontSize: 12 }}>auto_awesome</span>
              {vocab.aiQuestionCount}
            </span>
            <button onClick={() => onGenerate(vocab)}
              title="Tạo thêm câu hỏi AI"
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-purple-100 text-purple-400 hover:text-purple-600 transition-colors">
              <span className="material-symbols-outlined" style={{ fontSize: 14 }}>add</span>
            </button>
          </div>
        ) : (
          <button onClick={() => onGenerate(vocab)}
            className="flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-lg bg-purple-50 text-purple-600 hover:bg-purple-100 border border-purple-200 transition-all">
            <span className="material-symbols-outlined" style={{ fontSize: 13 }}>auto_awesome</span>
            Tạo quiz
          </button>
        )}
      </td>

      {/* Actions */}
      <td className="px-4 py-3">
        <div className="flex gap-1">
          <button onClick={() => onEdit(vocab)}
            className="w-8 h-8 rounded-lg hover:bg-surface-container flex items-center justify-center transition-colors">
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 16 }}>edit</span>
          </button>
          <button onClick={() => onDelete(vocab.id)}
            className="w-8 h-8 rounded-lg hover:bg-error/10 flex items-center justify-center transition-colors">
            <span className="material-symbols-outlined text-error" style={{ fontSize: 16 }}>delete</span>
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── AI Generate button ───────────────────────────────────────────────────────
function AIGenerateButton({
  selectedIds,
  onDone,
}: {
  selectedIds: Set<string>;
  onDone: (questionCounts: Record<string, number>) => void;
}) {
  const [generating, setGenerating] = useState(false);
  const [done, setDone] = useState(false);
  const [count, setCount] = useState(0);
  const [error, setError] = useState("");

  const generate = async () => {
    setGenerating(true);
    setError("");
    try {
      const res = await fetch("/api/admin/ai-questions/generate-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vocabularyIds: Array.from(selectedIds) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể tạo AI Quiz");
      const savedCount = Array.isArray(data.results)
        ? data.results.reduce((sum: number, item: { savedCount?: number }) => sum + (item.savedCount ?? 0), 0)
        : 0;
      const questionCounts = Object.fromEntries(
        (data.results ?? []).map((item: { vocabularyId: string; questionCount?: number }) => [
          item.vocabularyId,
          item.questionCount ?? 0,
        ]),
      );
      setCount(savedCount);
      setDone(true);
      setTimeout(() => onDone(questionCounts), 2000);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể tạo AI Quiz");
    } finally {
      setGenerating(false);
    }
  };

  if (done) {
    return (
      <span className="text-sm font-bold text-green-400 flex items-center gap-1.5">
        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>check_circle</span>
        {count} câu hỏi AI đã tạo
      </span>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-xs text-red-300 max-w-52">{error}</span>}
      <button onClick={generate} disabled={generating}
        className="text-sm font-bold text-purple-300 hover:opacity-80 disabled:opacity-50 transition-opacity flex items-center gap-1.5">
      {generating ? (
        <>
          <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
          Đang tạo AI...
        </>
      ) : (
        <>
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>auto_awesome</span>
          Tạo AI Quiz
        </>
      )}
      </button>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function VocabularyPage() {
  const [vocabs, setVocabs]           = useState<Vocab[]>([]);
  const [total, setTotal]             = useState(0);
  const [loading, setLoading]         = useState(true);
  const [page, setPage]               = useState(1);
  const [search, setSearch]           = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [hskFilter, setHskFilter]     = useState("");
  const [contentFilter, setContentFilter] = useState<"" | LearningItemTypeValue>("");
  const [audioFilter, setAudioFilter] = useState<"" | "1" | "0">("");
  const [aiFilter, setAiFilter]       = useState<"" | "1" | "0">("");
  const [selected, setSelected]       = useState<Set<string>>(new Set());
  const [modal, setModal]             = useState<"add" | "edit" | null>(null);
  const [editingVocab, setEditingVocab] = useState<Vocab | null>(null);

  const LIMIT = 10;

  const matchesCurrentFilters = (vocab: Vocab) => {
    const query = search.trim().toLocaleLowerCase("vi");
    const matchesSearch = !query || [vocab.hanzi, vocab.pinyin, vocab.hanViet, vocab.meaningVi]
      .some((value) => value?.toLocaleLowerCase("vi").includes(query));
    const matchesHsk = !hskFilter || vocab.hskLevel === hskFilter;
    const matchesContent = !contentFilter || vocab.contentType === contentFilter;
    const matchesAudio = !audioFilter || (audioFilter === "1" ? Boolean(vocab.audioUrl) : !vocab.audioUrl);
    const hasAiQuestions = (vocab.aiQuestionCount ?? 0) > 0;
    const matchesAi = !aiFilter || (aiFilter === "1" ? hasAiQuestions : !hasAiQuestions);
    return matchesSearch && matchesHsk && matchesContent && matchesAudio && matchesAi;
  };

  const sortVocabs = (items: Vocab[]) => items.sort((a, b) =>
    a.hskLevel.localeCompare(b.hskLevel) || a.hanzi.localeCompare(b.hanzi, "zh"),
  );

  const applySavedVocab = (saved: Vocab) => {
    const wasVisible = vocabs.some((vocab) => vocab.id === saved.id);
    const isVisible = matchesCurrentFilters(saved);

    setVocabs((current) => {
      const withoutSaved = current.filter((vocab) => vocab.id !== saved.id);
      if (!isVisible) return withoutSaved;
      return sortVocabs([...withoutSaved, saved]).slice(0, LIMIT);
    });

    if (!wasVisible && isVisible) setTotal((current) => current + 1);
    if (wasVisible && !isVisible) setTotal((current) => Math.max(0, current - 1));
  };

  const applyAiQuestionCounts = (questionCounts: Record<string, number>) => {
    const affectedIds = new Set(Object.keys(questionCounts));
    const nextVocabs = vocabs.flatMap((vocab) => {
      if (!affectedIds.has(vocab.id)) return [vocab];
      const updated = { ...vocab, aiQuestionCount: questionCounts[vocab.id] };
      if (!matchesCurrentFilters(updated)) return [];
      return [updated];
    });
    const removedCount = vocabs.length - nextVocabs.length;
    setVocabs(nextVocabs);
    if (removedCount > 0) setTotal((current) => Math.max(0, current - removedCount));
  };

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);

  const onClickImport = () => {
    fileRef.current?.click();
  };

   const handleImport = async (file: File) => {
  if (!file) return;

  const formData = new FormData();
    formData.append("file", file);

    try {
      setImporting(true);

      const res = await fetch("/api/admin/vocabulary", {
        method: "PUT",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.error || "Import thất bại");
        return;
      }

      alert(
        `Import xong!\n` +
        `✔ Thành công: ${data.success}\n` +
        `✖ Thất bại: ${data.failed}`
      );

      fetchVocabs(); // reload list
    } catch (err) {
      console.error(err);
      alert("Lỗi khi import file");
    } finally {
      setImporting(false);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleImport(file);

    // reset để chọn lại cùng file vẫn trigger
    e.target.value = "";
  };


  const fetchVocabs = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: String(LIMIT),
      ...(search     && { q: search }),
      ...(hskFilter  && { hsk: hskFilter }),
      ...(contentFilter && { contentType: contentFilter }),
      ...(audioFilter && { audio: audioFilter }),
      ...(aiFilter    && { ai: aiFilter }),
    });
    const res  = await fetch(`/api/admin/vocabulary?${params}`);
    const data = await res.json();
    setVocabs(data.vocabulary ?? []);
    setTotal(data.pagination?.total ?? 0);
    setLoading(false);
  }, [page, search, hskFilter, contentFilter, audioFilter, aiFilter]);

  useEffect(() => { fetchVocabs(); }, [fetchVocabs]);

  // Search debounce
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá từ vựng này? Hành động không thể hoàn tác.")) return;
    const res = await fetch(`/api/admin/vocabulary/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json();
      alert(data.error ?? "Không thể xoá từ vựng");
      return;
    }
    setVocabs((current) => current.filter((vocab) => vocab.id !== id));
    setTotal((current) => Math.max(0, current - 1));
    setSelected(prev => { const s = new Set(prev); s.delete(id); return s; });
  };

  const handleDeleteSelected = async () => {
    if (!confirm(`Xoá ${selected.size} từ vựng đã chọn?`)) return;
    const ids = [...selected];
    const results = await Promise.all(ids.map(id =>
      fetch(`/api/admin/vocabulary/${id}`, { method: "DELETE" })
    ));
    const deletedIds = new Set(ids.filter((_, index) => results[index].ok));
    setVocabs((current) => current.filter((vocab) => !deletedIds.has(vocab.id)));
    setTotal((current) => Math.max(0, current - deletedIds.size));
    setSelected(new Set());
    if (deletedIds.size !== ids.length) alert("Một số từ vựng chưa thể xoá. Vui lòng thử lại.");
  };

  const handleGenerateAi = async (vocab: Vocab) => {
    if (!confirm(`Tạo câu hỏi AI cho từ "${vocab.hanzi}" (${vocab.meaningVi})?`)) return;
    const res = await fetch("/api/admin/ai-questions/generate-batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vocabularyIds: [vocab.id] }),
    });
    const data = await res.json();
    if (res.ok) {
      const saved = data.results?.[0]?.savedCount ?? 0;
      const questionCount = data.results?.[0]?.questionCount ?? vocab.aiQuestionCount ?? 0;
      applyAiQuestionCounts({ [vocab.id]: questionCount });
      alert(`Đã tạo ${saved} câu hỏi AI cho "${vocab.hanzi}". Vào trang AI Câu hỏi để duyệt.`);
    } else {
      alert("Lỗi: " + (data.error ?? "Không rõ"));
    }
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  };

  const toggleSelectAll = () => {
    if (selected.size === vocabs.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(vocabs.map(v => v.id)));
    }
  };

  const openEdit = (v: Vocab) => {
    setEditingVocab(v);
    setModal("edit");
  };

  const totalPages = Math.ceil(total / LIMIT);

  const PaginationBtn = ({ onClick, disabled, children }: any) => (
    <button onClick={onClick} disabled={disabled}
      className="w-8 h-8 flex items-center justify-center rounded-lg text-sm font-semibold hover:bg-surface-container disabled:opacity-30 transition-colors">
      {children}
    </button>
  );

  return (
    <div className="p-4 md:p-6">
      {/* Modal */}
      {modal && (
        <VocabModal
          initial={modal === "edit" ? editingVocab : null}
          onClose={() => { setModal(null); setEditingVocab(null); }}
          onSaved={applySavedVocab}
        />
      )}

      {/* ── Header ── */}
      <nav className="text-xs text-on-surface-variant mb-2 flex items-center gap-1">
        <span>Nội dung</span>
        <span className="material-symbols-outlined" style={{ fontSize: 14 }}>chevron_right</span>
        <span className="text-primary font-semibold">Quản lý từ vựng</span>
      </nav>

      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-on-surface">Thư viện Từ vựng Toàn hệ thống</h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Điều chỉnh và kiểm soát cơ sở dữ liệu ngôn ngữ. Tối ưu hoá cho tra cứu nhanh và chỉnh sửa hàng loạt.
          </p>
        </div>
        <div className="flex gap-3 flex-shrink-0">
          <button
            onClick={onClickImport}
            disabled={importing}
            className="flex items-center gap-2 px-4 py-2.5 border border-outline-variant/40 rounded-xl text-sm font-bold text-on-surface hover:bg-surface-container transition-all disabled:opacity-50"
          >
            {importing ? (
              <>
                <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                Đang import...
              </>
            ) : (
              <>
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>upload</span>
                Import CSV
              </>
            )}
          </button>

          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            ref={fileRef}
            onChange={onFileChange}
            hidden
          />
          
          <button onClick={() => setModal("add")}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-bold hover:brightness-110 transition-all shadow-md">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
            Thêm từ mới
          </button>
        </div>
      </div>

      {/* ── Filters + Stats ── */}
      <div className="flex flex-col lg:flex-row gap-4 mb-6">
        <div className="flex-1 bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-5 space-y-4">
          {/* Search */}
          <div className="flex items-center gap-2 border border-outline-variant/30 rounded-xl px-3 py-2.5 focus-within:border-primary transition-colors">
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 18 }}>search</span>
            <input value={searchInput} onChange={e => setSearchInput(e.target.value)}
              placeholder="Tra cứu Chữ Hán, Pinyin, Nghĩa..."
              className="flex-1 text-sm text-on-surface outline-none bg-transparent" />
            {searchInput && (
              <button onClick={() => { setSearchInput(""); setSearch(""); setPage(1); }}>
                <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 16 }}>close</span>
              </button>
            )}
          </div>

          {/* HSK filter */}
          <div>
            <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">Cấp độ HSK</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => { setHskFilter(""); setPage(1); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all
                  ${!hskFilter ? "bg-primary text-on-primary border-primary" : "border-outline-variant/30 text-on-surface-variant hover:bg-surface-container"}`}>
                Tất cả
              </button>
              {HSK_LEVELS.map(h => (
                <button key={h} onClick={() => { setHskFilter(hskFilter === h ? "" : h); setPage(1); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all
                    ${hskFilter === h ? "bg-primary text-on-primary border-primary" : "border-outline-variant/30 text-on-surface-variant hover:bg-surface-container"}`}>
                  {h}
                </button>
              ))}
            </div>
          </div>

          {/* Audio filter */}
          <div>
            <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">Loại nội dung</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => { setContentFilter(""); setPage(1); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${!contentFilter ? "bg-primary text-on-primary border-primary" : "border-outline-variant/30 text-on-surface-variant hover:bg-surface-container"}`}>
                Tất cả
              </button>
              {CONTENT_TYPES.map(type => (
                <button key={type.value} onClick={() => { setContentFilter(contentFilter === type.value ? "" : type.value); setPage(1); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${contentFilter === type.value ? "bg-primary text-on-primary border-primary" : "border-outline-variant/30 text-on-surface-variant hover:bg-surface-container"}`}>
                  {type.label}
                </button>
              ))}
            </div>
          </div>

          {/* Audio filter */}
          <div>
            <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">Trạng thái Audio</p>
            <div className="flex gap-2">
              {[
                { val: "" as const,  label: "Tất cả"  },
                { val: "1" as const, label: "Có audio" },
                { val: "0" as const, label: "Chưa có" },
              ].map(opt => (
                <button key={opt.val}
                  onClick={() => { setAudioFilter(opt.val); setPage(1); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all
                    ${audioFilter === opt.val
                      ? "bg-secondary text-white border-secondary"
                      : "border-outline-variant/30 text-on-surface-variant hover:bg-surface-container"}`}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* AI Quiz filter */}
          <div>
            <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">AI Quiz</p>
            <div className="flex gap-2">
              {[
                { val: "" as const,   label: "Tất cả"       },
                { val: "0" as const,  label: "🤖 Chưa tạo"  },
                { val: "1" as const,  label: "✅ Đã tạo"     },
              ].map(opt => (
                <button key={opt.val}
                  onClick={() => { setAiFilter(opt.val); setPage(1); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all
                    ${aiFilter === opt.val
                      ? "bg-purple-600 text-white border-purple-600"
                      : "border-outline-variant/30 text-on-surface-variant hover:bg-surface-container"}`}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Stats card */}
        <div className="bg-primary rounded-2xl p-6 min-w-[200px] flex flex-col justify-center relative overflow-hidden">
          <div className="absolute right-2 bottom-0 text-[7rem] chinese-text font-bold text-white/8 leading-none select-none pointer-events-none">詞</div>
          <p className="text-xs font-bold text-white/60 uppercase tracking-wider mb-1">Tổng cộng hệ thống</p>
          <p className="text-4xl font-extrabold text-white">
            {loading ? "—" : total.toLocaleString("vi-VN")}
          </p>
          <p className="text-sm text-white/70 mt-1">từ vựng</p>
          {hskFilter && (
            <p className="text-xs text-white/50 mt-2">Đang lọc: {hskFilter}</p>
          )}
        </div>
      </div>

      {/* ── Table ── */}
      <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-outline-variant/10 bg-surface-container">
                <th className="px-4 py-3 w-10">
                  <input type="checkbox"
                    checked={vocabs.length > 0 && selected.size === vocabs.length}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded accent-primary cursor-pointer" />
                </th>
                {["Từ vựng (chữ Hán)", "Pinyin", "Nghĩa tiếng Việt", "Cấp độ", "Audio", "AI Quiz", "Thao tác"].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-outline-variant/10">
                  {Array.from({ length: 7 }).map((_, j) => (
                    <td key={j} className="px-4 py-4">
                      <Skeleton className={`h-6 ${j === 0 ? "w-16" : j === 3 ? "w-full" : "w-20"}`} />
                    </td>
                  ))}
                </tr>
              ))}

              {!loading && vocabs.map(v => (
                <VocabRow key={v.id} vocab={v} selected={selected.has(v.id)}
                  onSelect={toggleSelect} onEdit={openEdit} onDelete={handleDelete} onGenerate={handleGenerateAi} />
              ))}

              {!loading && vocabs.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center py-16">
                    <span className="material-symbols-outlined text-5xl text-on-surface-variant/20 block mb-3">library_books</span>
                    <p className="text-sm text-on-surface-variant">
                      {search ? `Không tìm thấy từ nào cho "${search}"` : "Chưa có từ vựng nào"}
                    </p>
                    {!search && (
                      <button onClick={() => setModal("add")}
                        className="mt-4 px-4 py-2 bg-primary text-on-primary rounded-xl text-sm font-bold hover:brightness-110 transition-all">
                        + Thêm từ đầu tiên
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && total > 0 && (
          <div className="px-4 py-3 border-t border-outline-variant/10 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-on-surface-variant">
              Hiển thị <strong>{Math.min((page-1)*LIMIT+1, total)}–{Math.min(page*LIMIT, total)}</strong> trong <strong>{total.toLocaleString("vi-VN")}</strong> từ vựng
            </p>
            <div className="flex items-center gap-1">
              <PaginationBtn onClick={() => setPage(1)} disabled={page === 1}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>first_page</span>
              </PaginationBtn>
              <PaginationBtn onClick={() => setPage(p => p - 1)} disabled={page === 1}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>chevron_left</span>
              </PaginationBtn>

              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const p = Math.max(1, Math.min(totalPages - 4, page - 2)) + i;
                return (
                  <button key={p} onClick={() => setPage(p)}
                    className={`w-8 h-8 flex items-center justify-center rounded-lg text-sm font-semibold transition-colors
                      ${p === page ? "bg-primary text-on-primary" : "hover:bg-surface-container text-on-surface"}`}>
                    {p}
                  </button>
                );
              })}

              <PaginationBtn onClick={() => setPage(p => p + 1)} disabled={page === totalPages}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>chevron_right</span>
              </PaginationBtn>
              <PaginationBtn onClick={() => setPage(totalPages)} disabled={page === totalPages}>
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>last_page</span>
              </PaginationBtn>
            </div>
          </div>
        )}
      </div>

      {/* ── Bulk action bar ── */}
      {selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30
          bg-on-surface text-inverse-on-surface px-6 py-3 rounded-2xl shadow-2xl
          flex items-center gap-4 border border-white/10">
          <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
            <span className="text-xs font-bold text-on-primary">{selected.size}</span>
          </div>
          <span className="text-sm font-bold">từ đã chọn</span>
          <div className="w-px h-4 bg-white/20" />
          <AIGenerateButton selectedIds={selected} onDone={(questionCounts) => {
            applyAiQuestionCounts(questionCounts);
            setSelected(new Set());
          }} />
          <button onClick={handleDeleteSelected}
            className="text-sm font-bold text-error hover:opacity-80 transition-opacity flex items-center gap-1.5">
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>delete</span>
            Xóa hàng loạt
          </button>
          <button onClick={() => setSelected(new Set())}
            className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors ml-2">
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>close</span>
          </button>
        </div>
      )}
    </div>
  );
}
