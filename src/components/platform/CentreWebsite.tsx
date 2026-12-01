"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Site = { headline: string; intro: string; about: string | null; contactEmail: string | null; publishedAt: string | null };
type Post = { id: string; slug: string; title: string; excerpt: string; body: string; status: "DRAFT" | "PUBLISHED"; publishedAt: string | null; updatedAt: string };
type BlogForm = { title: string; slug: string; excerpt: string; body: string; published: boolean };
const emptyBlog: BlogForm = { title: "", slug: "", excerpt: "", body: "", published: false };
const fieldClass = "mt-1 block w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";
const actionClass = "inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-on-primary hover:brightness-110 disabled:opacity-50";

export function CentreWebsite({ slug, centreName, canWrite }: { slug: string; centreName: string; canWrite: boolean }) {
  const [site, setSite] = useState({ headline: "", intro: "", about: "", contactEmail: "", published: false });
  const [isLive, setIsLive] = useState(false);
  const [posts, setPosts] = useState<Post[]>([]);
  const [editingId, setEditingId] = useState("");
  const [blog, setBlog] = useState<BlogForm>(emptyBlog);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const apiBase = `/api/centres/${encodeURIComponent(slug)}`;
  const publicBase = `/c/${encodeURIComponent(slug)}`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [siteResponse, blogResponse] = await Promise.all([
        fetch(`${apiBase}/website`, { cache: "no-store" }),
        fetch(`${apiBase}/blog`, { cache: "no-store" }),
      ]);
      const [siteBody, blogBody] = await Promise.all([siteResponse.json(), blogResponse.json()]);
      if (!siteResponse.ok || !blogResponse.ok) throw new Error(siteBody.error ?? blogBody.error ?? "Không tải được website");
      const saved = siteBody.site as Site | null;
      if (saved) {
        setSite({ headline: saved.headline, intro: saved.intro, about: saved.about ?? "", contactEmail: saved.contactEmail ?? "", published: Boolean(saved.publishedAt) });
        setIsLive(Boolean(saved.publishedAt));
      }
      setPosts(blogBody.posts);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được website"); }
    finally { setLoading(false); }
  }, [apiBase]);

  useEffect(() => { void load(); }, [load]);

  async function saveSite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${apiBase}/website`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(site) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không lưu được website");
      setSite((current) => ({ ...current, published: Boolean(body.site.publishedAt) }));
      setIsLive(Boolean(body.site.publishedAt));
      setNotice(body.site.publishedAt ? "Website đã công khai." : "Đã lưu bản nháp website.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được website"); }
    finally { setBusy(false); }
  }

  async function savePost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(editingId ? `${apiBase}/blog/${encodeURIComponent(editingId)}` : `${apiBase}/blog`, {
        method: editingId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingId ? { title: blog.title, excerpt: blog.excerpt, body: blog.body, published: blog.published } : blog),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không lưu được bài viết");
      setNotice(blog.published ? "Bài viết đã xuất bản." : "Đã lưu bản nháp bài viết.");
      setEditingId(""); setBlog(emptyBlog); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được bài viết"); }
    finally { setBusy(false); }
  }

  async function deletePost(post: Post) {
    if (!window.confirm(`Xóa vĩnh viễn bài viết “${post.title}”?`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${apiBase}/blog/${encodeURIComponent(post.id)}`, { method: "DELETE" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không xóa được bài viết");
      setPosts((current) => current.filter((item) => item.id !== post.id));
      if (editingId === post.id) { setEditingId(""); setBlog(emptyBlog); }
      setNotice("Đã xóa bài viết.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không xóa được bài viết"); }
    finally { setBusy(false); }
  }

  return <>
    <div className="mt-6"><p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · Website centre</p><h1 className="mt-2 text-3xl font-extrabold">Website & blog</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-on-surface-variant">Giới thiệu {centreName} bằng nội dung của bạn. Chỉ thông tin bạn chọn xuất bản mới xuất hiện công khai.</p></div>
    {error && <p role="alert" className="mt-5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="mt-5 rounded-xl border border-green-300 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
    {!canWrite && <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Centre đang tạm dừng chỉnh sửa website và blog.</p>}
    {loading ? <p role="status" className="mt-6 text-sm text-on-surface-variant">Đang tải website…</p> : <div className="mt-7 space-y-6">
      <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Trang giới thiệu</h2><p className="mt-1 text-sm text-on-surface-variant">{isLive ? "Đang công khai" : "Bản nháp"}</p></div>{isLive && <Link href={publicBase} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-xl border border-primary/30 px-4 text-sm font-bold text-primary hover:bg-primary-container/40">Xem website ↗</Link>}</div><form onSubmit={saveSite} className="mt-5 grid gap-4 md:grid-cols-2"><label className="block text-sm font-semibold md:col-span-2">Tiêu đề chính<input required minLength={5} maxLength={180} value={site.headline} onChange={(event) => setSite({ ...site, headline: event.target.value })} className={fieldClass} placeholder="Học ngoại ngữ cùng chúng tôi" /></label><label className="block text-sm font-semibold md:col-span-2">Giới thiệu ngắn<textarea required minLength={20} maxLength={2000} rows={3} value={site.intro} onChange={(event) => setSite({ ...site, intro: event.target.value })} className={fieldClass} /></label><label className="block text-sm font-semibold md:col-span-2">Về centre<textarea maxLength={5000} rows={5} value={site.about} onChange={(event) => setSite({ ...site, about: event.target.value })} className={fieldClass} /></label><label className="block text-sm font-semibold">Email liên hệ công khai (tuỳ chọn)<input type="email" maxLength={254} value={site.contactEmail} onChange={(event) => setSite({ ...site, contactEmail: event.target.value })} className={fieldClass} /></label><label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={site.published} onChange={(event) => setSite({ ...site, published: event.target.checked })} />Công khai website</label><div className="md:col-span-2"><button disabled={!canWrite || busy} className={actionClass}>{busy ? "Đang lưu…" : "Lưu website"}</button></div></form></section>
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]"><div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Bài viết ({posts.length})</h2>{isLive && <Link href={`${publicBase}/blog`} className="text-sm font-bold text-primary hover:underline">Blog công khai →</Link>}</div>{posts.length === 0 && <p className="mt-5 rounded-xl bg-surface-container-low p-5 text-sm text-on-surface-variant">Chưa có bài viết. Tạo bản nháp đầu tiên bên cạnh.</p>}<ul className="mt-5 space-y-3">{posts.map((post) => <li key={post.id} className="rounded-xl border border-outline-variant/20 p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold">{post.title}</h3><p className="mt-1 text-xs text-on-surface-variant">/{post.slug} · {post.status === "PUBLISHED" ? "Đã xuất bản" : "Bản nháp"}</p></div><div className="flex gap-2"><button type="button" disabled={!canWrite || busy} onClick={() => { setEditingId(post.id); setBlog({ title: post.title, slug: post.slug, excerpt: post.excerpt, body: post.body, published: post.status === "PUBLISHED" }); }} className="min-h-11 rounded-lg px-2 text-sm font-bold text-primary hover:bg-primary-container/40 disabled:opacity-50">Sửa</button><button type="button" disabled={!canWrite || busy} onClick={() => void deletePost(post)} className="min-h-11 rounded-lg px-2 text-sm font-bold text-error hover:bg-error-container/40 disabled:opacity-50">Xóa</button></div></div><p className="mt-3 text-sm text-on-surface-variant">{post.excerpt}</p>{isLive && post.status === "PUBLISHED" && <Link href={`${publicBase}/blog/${encodeURIComponent(post.slug)}`} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-primary hover:underline">Xem bài ↗</Link>}</li>)}</ul></div>
      <div className="self-start rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6"><h2 className="text-lg font-bold">{editingId ? "Chỉnh sửa bài viết" : "Tạo bài viết"}</h2><p className="mt-2 text-sm text-on-surface-variant">Bài viết hiển thị văn bản thuần. Slug giữ nguyên sau khi tạo để URL ổn định.</p><form onSubmit={savePost} className="mt-5 space-y-4"><label className="block text-sm font-semibold">Tiêu đề<input required minLength={5} maxLength={180} value={blog.title} onChange={(event) => setBlog({ ...blog, title: event.target.value })} className={fieldClass} /></label><label className="block text-sm font-semibold">Slug<input required disabled={Boolean(editingId)} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={90} value={blog.slug} onChange={(event) => setBlog({ ...blog, slug: event.target.value.toLowerCase() })} className={fieldClass} placeholder="kinh-nghiem-hoc-ngoai-ngu" /></label><label className="block text-sm font-semibold">Tóm tắt<textarea required minLength={20} maxLength={320} rows={3} value={blog.excerpt} onChange={(event) => setBlog({ ...blog, excerpt: event.target.value })} className={fieldClass} /></label><label className="block text-sm font-semibold">Nội dung<textarea required minLength={40} maxLength={50000} rows={9} value={blog.body} onChange={(event) => setBlog({ ...blog, body: event.target.value })} className={fieldClass} /></label><label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={blog.published} onChange={(event) => setBlog({ ...blog, published: event.target.checked })} />Xuất bản bài viết</label><div className="flex flex-wrap gap-2"><button disabled={!canWrite || busy} className={actionClass}>{busy ? "Đang lưu…" : editingId ? "Lưu bài viết" : "Tạo bài viết"}</button>{editingId && <button type="button" onClick={() => { setEditingId(""); setBlog(emptyBlog); }} className="min-h-11 rounded-xl px-3 text-sm font-semibold">Hủy sửa</button>}</div></form></div></section>
    </div>}
  </>;
}
