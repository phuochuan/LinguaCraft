"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { teachingLanguageNames } from "@/lib/teaching-languages";

type Lesson = { id: string; title: string; body: string | null; durationMins: number; required: boolean; sortOrder: number };
type Chapter = { id: string; title: string; sortOrder: number; lessons: Lesson[] };
type Course = { id: string; title: string; languageCode: string; levelLabel: string | null; description: string | null; publishedRevisionId: string | null };
type Editing = { kind: "chapter" | "lesson"; id: string; title: string; body: string; durationMins: number; required: boolean };

const fieldClass = "mt-1 block w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";
const buttonClass = "inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-on-primary hover:brightness-110 disabled:opacity-50";

export function CentreCourseContent({ slug, course, canEdit }: { slug: string; course: Course; canEdit: boolean }) {
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [chapterTitle, setChapterTitle] = useState("");
  const [lessonDraft, setLessonDraft] = useState({ chapterId: "", title: "", body: "", durationMins: 15, required: true });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [publishedRevisionId, setPublishedRevisionId] = useState(course.publishedRevisionId);
  const [revisionVersion, setRevisionVersion] = useState<number | null>(null);
  const url = `/api/centres/${encodeURIComponent(slug)}/courses/${encodeURIComponent(course.id)}/content`;
  const publishUrl = `/api/centres/${encodeURIComponent(slug)}/courses/${encodeURIComponent(course.id)}/publish`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(url, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không tải được học liệu");
      setChapters(body.chapters);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được học liệu"); }
    finally { setLoading(false); }
  }, [url]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    void fetch(publishUrl, { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const body = await response.json();
      setPublishedRevisionId(body.publishedRevisionId);
      setRevisionVersion(body.revisions.find((item: { id: string; version: number }) => item.id === body.publishedRevisionId)?.version ?? null);
    }).catch(() => undefined);
  }, [publishUrl]);

  async function publish() {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(publishUrl, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không xuất bản được khóa học");
      setPublishedRevisionId(body.revision.id);
      setRevisionVersion(body.revision.version);
      setNotice(`Đã xuất bản phiên bản ${body.revision.version}. Các lớp đang dùng phiên bản cũ không bị thay đổi.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không xuất bản được khóa học"); }
    finally { setBusy(false); }
  }

  async function send(method: "POST" | "PATCH", input: Record<string, unknown>) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không lưu được học liệu");
      await load();
      setNotice(method === "POST" ? "Đã thêm vào bản nháp khoá học." : "Đã lưu thay đổi.");
      return true;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được học liệu"); return false; }
    finally { setBusy(false); }
  }

  async function addChapter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await send("POST", { kind: "chapter", title: chapterTitle })) setChapterTitle("");
  }

  async function addLesson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await send("POST", { kind: "lesson", ...lessonDraft })) setLessonDraft({ chapterId: "", title: "", body: "", durationMins: 15, required: true });
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    if (await send("PATCH", editing)) setEditing(null);
  }

  return <>
    <div className="mt-6"><p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · Học liệu centre</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight">{course.title}</h1><p className="mt-2 text-sm text-on-surface-variant">{teachingLanguageNames([course.languageCode])[0]}{course.levelLabel ? ` · ${course.levelLabel}` : ""} · {publishedRevisionId ? "Bản nháp & phiên bản đã xuất bản" : "Bản nháp"}</p>{course.description && <p className="mt-3 max-w-2xl text-sm leading-6 text-on-surface-variant">{course.description}</p>}<p className="mt-4 max-w-2xl rounded-xl border border-amber-300/40 bg-amber-50 p-3 text-sm text-amber-950">Học liệu thuộc centre đang chọn. Nội dung chỉnh sửa được giữ ở bản nháp cho tới lần xuất bản tiếp theo.</p></div>
    <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline-variant/25 bg-surface-container-lowest p-4" aria-label="Xuất bản khóa học"><div><p className="font-bold">{publishedRevisionId ? `Đã xuất bản${revisionVersion ? ` · Phiên bản ${revisionVersion}` : ""}` : "Chưa xuất bản"}</p><p className="mt-1 text-sm text-on-surface-variant">Lớp học dùng bản chụp nội dung tại thời điểm xuất bản. Bạn vẫn có thể sửa bản nháp.</p></div><button type="button" disabled={!canEdit || busy || loading || chapters.length === 0} onClick={publish} className={buttonClass}>{busy ? "Đang xử lý…" : publishedRevisionId ? "Xuất bản bản mới" : "Xuất bản khóa học"}</button></section>
    {error && <p role="alert" className="mt-5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="mt-5 rounded-xl border border-green-300 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
    {!canEdit && <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Centre đang tạm dừng chỉnh sửa, hoặc ngôn ngữ khoá học đã được bỏ khỏi cấu hình centre.</p>}
    <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-label="Chương và bài học" className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6"><div className="flex items-center justify-between gap-2"><h2 className="text-lg font-bold">Chương & bài học</h2>{loading && <span role="status" className="text-sm text-on-surface-variant">Đang tải…</span>}</div>
        {!loading && chapters.length === 0 && <p className="mt-5 rounded-xl bg-surface-container-low p-6 text-center text-sm text-on-surface-variant">Chưa có chương. Tạo chương đầu tiên để sắp xếp bài học.</p>}
        <ol className="mt-5 space-y-4">{chapters.map((chapter, index) => <li key={chapter.id} className="rounded-xl border border-outline-variant/25 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{index + 1}. {chapter.title}</h3><button type="button" disabled={!canEdit || busy} onClick={() => setEditing({ kind: "chapter", id: chapter.id, title: chapter.title, body: "", durationMins: 15, required: true })} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary-container/40 disabled:opacity-50">Đổi tên</button></div>
          {chapter.lessons.length === 0 ? <p className="mt-3 text-sm text-on-surface-variant">Chưa có bài học.</p> : <ol className="mt-3 space-y-2">{chapter.lessons.map((lesson, lessonIndex) => <li key={lesson.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-surface-container-low p-3"><div className="min-w-0"><p className="font-semibold">{lessonIndex + 1}. {lesson.title}</p><p className="mt-1 text-xs text-on-surface-variant">{lesson.durationMins} phút · {lesson.required ? "Bắt buộc" : "Tùy chọn"}</p>{lesson.body && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-on-surface-variant">{lesson.body}</p>}</div><button type="button" disabled={!canEdit || busy} onClick={() => setEditing({ kind: "lesson", id: lesson.id, title: lesson.title, body: lesson.body ?? "", durationMins: lesson.durationMins, required: lesson.required })} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary-container/40 disabled:opacity-50">Chỉnh sửa</button></li>)}</ol>}
          {canEdit && <button type="button" onClick={() => { setEditing(null); setLessonDraft({ chapterId: chapter.id, title: "", body: "", durationMins: 15, required: true }); }} className="mt-3 min-h-11 text-sm font-bold text-primary hover:underline">+ Thêm bài học vào chương</button>}
        </li>)}</ol>
      </section>
      <aside className="space-y-5">
        <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5"><h2 className="text-lg font-bold">Tạo chương</h2><form onSubmit={addChapter} className="mt-4 space-y-3"><label className="block text-sm font-semibold">Tên chương<input required minLength={2} maxLength={160} value={chapterTitle} onChange={(event) => setChapterTitle(event.target.value)} className={fieldClass} placeholder="Ví dụ: Giao tiếp hằng ngày" /></label><button disabled={!canEdit || busy} className={buttonClass}>{busy ? "Đang lưu…" : "Thêm chương"}</button></form></section>
        {lessonDraft.chapterId && <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5"><h2 className="text-lg font-bold">Thêm bài học</h2><p className="mt-1 text-xs text-on-surface-variant">{chapters.find((chapter) => chapter.id === lessonDraft.chapterId)?.title}</p><form onSubmit={addLesson} className="mt-4 space-y-3"><label className="block text-sm font-semibold">Tên bài học<input required minLength={2} maxLength={160} value={lessonDraft.title} onChange={(event) => setLessonDraft({ ...lessonDraft, title: event.target.value })} className={fieldClass} /></label><label className="block text-sm font-semibold">Nội dung<textarea maxLength={10000} rows={5} value={lessonDraft.body} onChange={(event) => setLessonDraft({ ...lessonDraft, body: event.target.value })} className={fieldClass} placeholder="Nội dung bài học" /></label><label className="block text-sm font-semibold">Thời lượng (phút)<input type="number" min={1} max={240} value={lessonDraft.durationMins} onChange={(event) => setLessonDraft({ ...lessonDraft, durationMins: Number(event.target.value) })} className={fieldClass} /></label><label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={lessonDraft.required} onChange={(event) => setLessonDraft({ ...lessonDraft, required: event.target.checked })} />Bài bắt buộc</label><div className="flex flex-wrap gap-2"><button disabled={!canEdit || busy} className={buttonClass}>{busy ? "Đang lưu…" : "Thêm bài"}</button><button type="button" onClick={() => setLessonDraft({ chapterId: "", title: "", body: "", durationMins: 15, required: true })} className="min-h-11 rounded-xl px-3 text-sm font-semibold">Hủy</button></div></form></section>}
        {editing && <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5"><h2 className="text-lg font-bold">{editing.kind === "chapter" ? "Đổi tên chương" : "Chỉnh sửa bài học"}</h2><form onSubmit={saveEdit} className="mt-4 space-y-3"><label className="block text-sm font-semibold">Tên<input required minLength={2} maxLength={160} value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} className={fieldClass} /></label>{editing.kind === "lesson" && <><label className="block text-sm font-semibold">Nội dung<textarea maxLength={10000} rows={5} value={editing.body} onChange={(event) => setEditing({ ...editing, body: event.target.value })} className={fieldClass} /></label><label className="block text-sm font-semibold">Thời lượng (phút)<input type="number" min={1} max={240} value={editing.durationMins} onChange={(event) => setEditing({ ...editing, durationMins: Number(event.target.value) })} className={fieldClass} /></label><label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={editing.required} onChange={(event) => setEditing({ ...editing, required: event.target.checked })} />Bài bắt buộc</label></>}<div className="flex flex-wrap gap-2"><button disabled={!canEdit || busy} className={buttonClass}>Lưu thay đổi</button><button type="button" onClick={() => setEditing(null)} className="min-h-11 rounded-xl px-3 text-sm font-semibold">Hủy</button></div></form></section>}
      </aside>
    </div>
  </>;
}
