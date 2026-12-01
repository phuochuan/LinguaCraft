"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { teachingLanguageNames } from "@/lib/teaching-languages";

type Course = { id: string; title: string; description: string | null; languageCode: string; levelLabel: string | null; publishedRevisionId: string | null; createdAt: string };

export function CentreCourses({ slug, name, languages, canCreate }: { slug: string; name: string; languages: string[]; canCreate: boolean }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [languageCode, setLanguageCode] = useState(languages[0] ?? "");
  const [levelLabel, setLevelLabel] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/centres/${encodeURIComponent(slug)}/courses`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không tải được khoá học");
      setCourses(body.courses);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được khoá học");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => { void load(); }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/centres/${encodeURIComponent(slug)}/courses`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description, languageCode, levelLabel }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không tạo được khoá học");
      setCourses((current) => [body.course, ...current]);
      setTitle(""); setDescription(""); setLevelLabel("");
      setSuccess("Đã tạo khoá học trong centre này.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tạo được khoá học");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="mt-6"><p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · {name}</p><h1 className="mt-2 text-3xl font-extrabold">Khoá học của centre</h1><p className="mt-2 text-sm text-on-surface-variant">Mỗi khoá học thuộc centre này và có ngôn ngữ, cấp độ riêng. Khoá học mới chưa được xuất bản cho học viên.</p></div>
    {error && <p role="alert" className="mt-5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {success && <p role="status" className="mt-5 rounded-xl border border-green-300 bg-green-50 p-4 text-sm text-green-800">{success}</p>}
    <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_350px]">
      <section aria-label="Danh sách khoá học" className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">Khoá học ({courses.length})</h2>{loading && <span role="status" className="text-sm text-on-surface-variant">Đang tải…</span>}</div>
        {!loading && courses.length === 0 && <div className="mt-6 rounded-xl bg-surface-container-low p-6 text-center"><span aria-hidden="true" className="material-symbols-outlined text-3xl text-primary">menu_book</span><p className="mt-2 font-semibold">Chưa có khoá học</p><p className="mt-1 text-sm text-on-surface-variant">Tạo khoá đầu tiên cho một ngôn ngữ của centre.</p></div>}
        <ul className="mt-5 space-y-3">{courses.map((course) => <li key={course.id} className="rounded-xl border border-outline-variant/20 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold">{course.title}</h3><p className="mt-1 text-xs text-on-surface-variant">{teachingLanguageNames([course.languageCode])[0]}{course.levelLabel ? ` · ${course.levelLabel}` : ""}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${course.publishedRevisionId ? "bg-green-100 text-green-800" : "bg-surface-container"}`}>{course.publishedRevisionId ? "Đã xuất bản" : "Bản nháp"}</span></div>{course.description && <p className="mt-3 text-sm leading-6 text-on-surface-variant">{course.description}</p>}<Link href={`/centres/${encodeURIComponent(slug)}/courses/${encodeURIComponent(course.id)}`} className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-primary/30 px-4 text-sm font-bold text-primary hover:bg-primary-container/40">Chương & bài học →</Link></li>)}</ul>
      </section>
      <aside className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6"><h2 className="text-lg font-bold">Tạo khoá học</h2><p className="mt-2 text-sm text-on-surface-variant">Sau khi tạo, thêm chương và bài học rồi xuất bản để dùng khóa học cho lớp.</p>
        {!canCreate && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Centre đang tạm dừng tạo nội dung.</p>}
        {languages.length === 0 && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Platform Owner cần cấu hình ít nhất một ngôn ngữ cho centre.</p>}
        <form onSubmit={create} className="mt-5 space-y-4"><label className="block text-sm font-semibold">Tên khoá học<input required minLength={2} maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 block w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-3 outline-none focus:border-primary" placeholder="Ví dụ: Giao tiếp căn bản" /></label><label className="block text-sm font-semibold">Ngôn ngữ<select required value={languageCode} onChange={(event) => setLanguageCode(event.target.value)} className="mt-1 block w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-3 outline-none focus:border-primary">{languages.map((code) => <option key={code} value={code}>{teachingLanguageNames([code])[0]}</option>)}</select></label><label className="block text-sm font-semibold">Cấp độ / chứng chỉ<input maxLength={60} value={levelLabel} onChange={(event) => setLevelLabel(event.target.value)} className="mt-1 block w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-3 outline-none focus:border-primary" placeholder="Ví dụ: A1, HSK 2, JLPT N5" /></label><label className="block text-sm font-semibold">Mô tả<textarea maxLength={1200} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 block w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-3 outline-none focus:border-primary" /></label><button disabled={busy || !canCreate || languages.length === 0} className="min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-bold text-on-primary disabled:opacity-50">{busy ? "Đang tạo…" : "Tạo bản nháp"}</button></form>
      </aside>
    </div>
  </>;
}
