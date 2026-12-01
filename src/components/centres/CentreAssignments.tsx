"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type Role = "OWNER" | "ADMIN" | "TEACHER" | "STUDENT";
type ClassOption = { id: string; name: string; courseRevisionId: string | null };
type Assignment = { id: string; classId: string; title: string; instructions: string; dueAt: string; allowLate: boolean; maxAttempts: number; class: { name: string; status: string }; _count: { submissions: number }; submissions?: Submission[] };
type Grade = { id: string; revision: number; score: string; passed: boolean; feedback: string | null; reason: string | null; reassign: boolean; createdAt: string; grader: { user: { name: string } | null } };
type Submission = { id: string; enrollmentId: string; attempt: number; status: "SUBMITTED" | "GRADED"; textContent: string; isLate: boolean; submittedAt: string; enrollment: { student: { inviteEmail: string; user: { name: string } | null } }; gradeRevisions: Grade[] };
type Detail = { assignment: Assignment; submissions: Submission[]; role: Role; enrollmentId: string | null };

const field = "min-h-11 w-full rounded-xl border border-outline-variant/40 bg-white px-3 py-2 text-sm outline-none focus:border-primary";
const primary = "min-h-11 rounded-xl bg-primary px-5 py-2 text-sm font-bold text-on-primary disabled:opacity-50";
const dateLabel = (value: string) => new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

export function CentreAssignments({ slug, centreName }: { slug: string; centreName: string }) {
  const base = `/api/centres/${encodeURIComponent(slug)}/assignments`;
  const [role, setRole] = useState<Role>("STUDENT");
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState({ classId: "", title: "", instructions: "", dueAt: "", allowLate: false, maxAttempts: 1 });
  const [answer, setAnswer] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch(base, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không tải được bài tập");
      setAssignments(body.assignments);
      setClasses(body.classes);
      setRole(body.role);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được bài tập"); }
    finally { setLoading(false); }
  }, [base]);

  const open = useCallback(async (id: string) => {
    try {
      const response = await fetch(`${base}/${encodeURIComponent(id)}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không tải được chi tiết bài tập");
      setDetail(body);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được chi tiết bài tập"); }
  }, [base]);

  useEffect(() => { void load(); }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...draft, dueAt: new Date(draft.dueAt).toISOString() }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không giao được bài");
      setDraft({ classId: "", title: "", instructions: "", dueAt: "", allowLate: false, maxAttempts: 1 });
      setNotice("Đã giao bài cho lớp. Học viên ghi danh sau cũng sẽ thấy bài này.");
      await load(); await open(body.assignment.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không giao được bài"); }
    finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!detail) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${base}/${encodeURIComponent(detail.assignment.id)}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ textContent: answer }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không nộp được bài");
      setAnswer(""); setNotice("Đã nộp bài. Nội dung và thời gian nộp được lưu trong lịch sử.");
      await load(); await open(detail.assignment.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không nộp được bài"); }
    finally { setBusy(false); }
  }

  async function grade(submissionId: string, input: { score: number; passed: boolean; feedback: string; reason: string; reassign: boolean }) {
    if (!detail) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${base}/${encodeURIComponent(detail.assignment.id)}/grade/${encodeURIComponent(submissionId)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Không lưu được điểm");
      setNotice("Đã công bố điểm và lưu lịch sử chấm."); await open(detail.assignment.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được điểm"); }
    finally { setBusy(false); }
  }

  const isStudent = role === "STUDENT";
  const latest = detail?.submissions[0];
  const canRetry = !latest || (latest.status === "GRADED" && latest.gradeRevisions[0]?.reassign && latest.attempt < detail.assignment.maxAttempts);
  const pastDue = !!detail && new Date() > new Date(detail.assignment.dueAt);
  return <main className="px-5 py-8 sm:px-8"><div className="mx-auto max-w-6xl">
    <p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · {centreName}</p>
    <h1 className="mt-2 text-3xl font-extrabold">Bài tập theo lớp</h1>
    <p className="mt-2 text-sm text-on-surface-variant">{isStudent ? "Xem bài được giao, nộp bài và theo dõi điểm của bạn." : "Giao bài cho lớp, xem bài nộp và công bố điểm có lịch sử."}</p>
    {error && <p role="alert" className="mt-5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="mt-5 rounded-xl border border-green-300 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}
    <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,.8fr)]">
      <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6"><h2 className="text-lg font-bold">Bài đã giao ({assignments.length})</h2>
        {loading && <p role="status" className="mt-4 text-sm">Đang tải bài tập…</p>}
        {!loading && assignments.length === 0 && <p className="mt-4 rounded-xl bg-surface-container-low p-5 text-sm text-on-surface-variant">{isStudent ? "Lớp của bạn chưa có bài tập." : "Chưa có bài tập. Chọn lớp đang mở để giao bài đầu tiên."}</p>}
        <ul className="mt-4 space-y-3">{assignments.map((item) => <li key={item.id}><button type="button" onClick={() => void open(item.id)} className={`w-full rounded-xl border p-4 text-left hover:border-primary ${detail?.assignment.id === item.id ? "border-primary bg-primary-container/20" : "border-outline-variant/25"}`}><span className="block font-bold">{item.title}</span><span className="mt-1 block text-sm text-on-surface-variant">{item.class.name} · Hạn {dateLabel(item.dueAt)}</span><span className="mt-2 block text-xs text-on-surface-variant">{isStudent ? `${item.submissions?.length ?? 0} lần nộp` : `${item._count.submissions} bài nộp`} · {item.allowLate ? "Cho phép nộp muộn" : "Đúng hạn"}</span></button></li>)}</ul>
      </section>
      {!isStudent && <section className="h-fit rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6"><h2 className="text-lg font-bold">Giao bài mới</h2><form onSubmit={(event) => void create(event)} className="mt-4 space-y-4"><label className="grid gap-1 text-sm font-semibold">Lớp<select required className={field} value={draft.classId} onChange={(event) => setDraft({ ...draft, classId: event.target.value })}><option value="">Chọn lớp đang mở</option>{classes.filter((item) => item.courseRevisionId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="grid gap-1 text-sm font-semibold">Tên bài<input required minLength={2} maxLength={160} className={field} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label><label className="grid gap-1 text-sm font-semibold">Yêu cầu<textarea required minLength={2} maxLength={10000} rows={5} className={field} value={draft.instructions} onChange={(event) => setDraft({ ...draft, instructions: event.target.value })} /></label><label className="grid gap-1 text-sm font-semibold">Hạn nộp<input type="datetime-local" required className={field} value={draft.dueAt} onChange={(event) => setDraft({ ...draft, dueAt: event.target.value })} /></label><div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1 text-sm font-semibold">Số lần nộp tối đa<input type="number" min={1} max={10} className={field} value={draft.maxAttempts} onChange={(event) => setDraft({ ...draft, maxAttempts: Number(event.target.value) })} /></label><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={draft.allowLate} onChange={(event) => setDraft({ ...draft, allowLate: event.target.checked })} />Cho phép nộp muộn</label></div><button disabled={busy || classes.length === 0} className={primary}>Giao bài cho lớp</button></form></section>}
    </div>
    {detail && <section className="mt-6 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">{detail.assignment.class.name}</p><h2 className="mt-2 text-2xl font-extrabold">{detail.assignment.title}</h2></div><span className="rounded-full bg-surface-container px-3 py-1 text-xs font-bold">Hạn {dateLabel(detail.assignment.dueAt)}</span></div><p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-on-surface-variant">{detail.assignment.instructions}</p><p className="mt-3 text-xs text-on-surface-variant">Tối đa {detail.assignment.maxAttempts} lần nộp · {detail.assignment.allowLate ? "Có thể nộp muộn" : "Không nhận bài muộn"}</p>
      {isStudent ? <div className="mt-6 grid gap-5 lg:grid-cols-2"><section><h3 className="font-bold">Bài nộp của tôi</h3>{detail.submissions.length === 0 && <p className="mt-2 text-sm text-on-surface-variant">Bạn chưa nộp bài.</p>}{detail.submissions.map((submission) => <SubmissionHistory key={submission.id} submission={submission} />)}</section><section><h3 className="font-bold">Nộp bài</h3>{(!canRetry || (pastDue && !detail.assignment.allowLate) || detail.assignment.class.status !== "ACTIVE") && <p className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{pastDue && !detail.assignment.allowLate ? "Đã quá hạn nộp." : !canRetry ? "Cần giáo viên giao lại và còn lượt nộp." : "Lớp đã kết thúc."}</p>}{canRetry && (!pastDue || detail.assignment.allowLate) && detail.assignment.class.status === "ACTIVE" && <form onSubmit={(event) => void submit(event)} className="mt-3 space-y-3"><label className="grid gap-2 text-sm font-semibold">Nội dung bài làm<textarea required minLength={1} maxLength={30000} rows={8} className={field} value={answer} onChange={(event) => setAnswer(event.target.value)} /></label><button disabled={busy} className={primary}>Nộp bài</button></form>}</section></div> : <div className="mt-6"><h3 className="font-bold">Bài nộp ({detail.submissions.length})</h3>{detail.submissions.length === 0 && <p className="mt-2 text-sm text-on-surface-variant">Chưa có học viên nộp bài.</p>}<div className="mt-3 space-y-4">{detail.submissions.map((submission) => <article key={submission.id} className="rounded-xl border border-outline-variant/25 p-4"><p className="font-bold">{submission.enrollment.student.user?.name || submission.enrollment.student.inviteEmail} · Lần {submission.attempt}</p><SubmissionHistory submission={submission} /><GradeForm key={`${submission.id}-${submission.gradeRevisions.length}`} submission={submission} maxAttempts={detail.assignment.maxAttempts} busy={busy} onGrade={(input) => void grade(submission.id, input)} /></article>)}</div></div>}
    </section>}
  </div></main>;
}

function SubmissionHistory({ submission }: { submission: Submission }) {
  return <div className="mt-3 rounded-xl bg-surface-container-low p-4"><p className="text-xs text-on-surface-variant">Lần {submission.attempt} · {dateLabel(submission.submittedAt)}{submission.isLate ? " · Nộp muộn" : ""}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm">{submission.textContent}</p>{submission.gradeRevisions.map((grade) => <div key={grade.id} className="mt-3 border-t border-outline-variant/25 pt-3 text-sm"><p className="font-bold">Điểm {grade.score}/10 · {grade.passed ? "Đạt" : "Chưa đạt"}{grade.reassign ? " · Được nộp lại" : ""}</p>{grade.feedback && <p className="mt-1 whitespace-pre-wrap">{grade.feedback}</p>}<p className="mt-1 text-xs text-on-surface-variant">Lần chấm {grade.revision} · {dateLabel(grade.createdAt)} · {grade.grader.user?.name || "Giáo viên"}{grade.reason ? ` · Lý do: ${grade.reason}` : ""}</p></div>)}</div>;
}

function GradeForm({ submission, maxAttempts, busy, onGrade }: { submission: Submission; maxAttempts: number; busy: boolean; onGrade: (value: { score: number; passed: boolean; feedback: string; reason: string; reassign: boolean }) => void }) {
  const current = submission.gradeRevisions[0];
  const [score, setScore] = useState(current ? Number(current.score) : 0);
  const [passed, setPassed] = useState(current?.passed ?? false);
  const [feedback, setFeedback] = useState(current?.feedback ?? "");
  const [reason, setReason] = useState("");
  const [reassign, setReassign] = useState(current?.reassign ?? false);
  return <form onSubmit={(event) => { event.preventDefault(); onGrade({ score, passed, feedback, reason, reassign }); }} className="mt-4 grid gap-3 border-t border-outline-variant/25 pt-4 sm:grid-cols-2"><label className="grid gap-1 text-sm font-semibold">Điểm /10<input type="number" min={0} max={10} step="0.01" required className={field} value={score} onChange={(event) => setScore(Number(event.target.value))} /></label><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={passed} onChange={(event) => setPassed(event.target.checked)} />Đạt yêu cầu</label><label className="grid gap-1 text-sm font-semibold sm:col-span-2">Nhận xét<textarea maxLength={5000} rows={3} className={field} value={feedback} onChange={(event) => setFeedback(event.target.value)} /></label>{current && <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Lý do sửa điểm<input required minLength={2} maxLength={500} className={field} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}<label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" disabled={submission.attempt >= maxAttempts} checked={reassign} onChange={(event) => setReassign(event.target.checked)} />Cho nộp lại {submission.attempt >= maxAttempts ? "(đã hết lượt)" : ""}</label><button disabled={busy} className={primary}>{current ? "Lưu bản sửa điểm" : "Công bố điểm"}</button></form>;
}
