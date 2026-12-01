"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Role = "OWNER" | "ADMIN" | "TEACHER" | "STUDENT";
type Course = { id: string; title: string; languageCode: string; publishedRevisionId: string | null };
type Member = { id: string; role: string; status: string; inviteEmail: string; user: { name: string } | null };
type ClassItem = { id: string; name: string; description: string | null; scheduleNote: string | null; status: "ACTIVE" | "CLOSED"; course: { id: string; title: string; languageCode: string }; teacher: { id: string; inviteEmail: string; user: { name: string } | null }; _count: { enrollments: number } };
type Enrollment = { id: string; status: "ACTIVE" | "WITHDRAWN" | "COMPLETED"; joinedAt: string; leftAt: string | null; leaveReason: string | null; transferredFromId: string | null; studentMembershipId: string; student: { inviteEmail: string; user: { name: string } | null } };

export function ClassesManager({ slug, actorRole, actorMembershipId }: { slug: string; actorRole: Role; actorMembershipId: string }) {
  const base = `/api/centres/${encodeURIComponent(slug)}/classes`;
  const manager = actorRole === "OWNER" || actorRole === "ADMIN";
  const canCreate = manager || actorRole === "TEACHER";
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [courseId, setCourseId] = useState("");
  const [teacherId, setTeacherId] = useState(actorMembershipId);
  const [scheduleNote, setScheduleNote] = useState("");
  const [studentId, setStudentId] = useState("");
  const [transferFromId, setTransferFromId] = useState("");
  const [sourceEnrollments, setSourceEnrollments] = useState<{ id: string; classId: string; class: { name: string } }[]>([]);

  const load = useCallback(async () => {
    try {
      const response = await fetch(base, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không tải được lớp học");
      setClasses(data.classes); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được lớp học"); }
    finally { setLoading(false); }
  }, [base]);
  const loadEnrollments = useCallback(async (classId: string) => {
    if (!manager && actorRole !== "TEACHER") return;
    const response = await fetch(`${base}/${encodeURIComponent(classId)}/enrollments`, { cache: "no-store" });
    const data = await response.json();
    if (response.ok) setEnrollments(data.enrollments);
    else setError(data.error ?? "Không tải được ghi danh");
  }, [base, manager, actorRole]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!canCreate) return;
    void fetch(`/api/centres/${encodeURIComponent(slug)}/courses`, { cache: "no-store" }).then((r) => r.json()).then((data) => setCourses(data.courses ?? []));
    if (manager) void fetch(`/api/centres/${encodeURIComponent(slug)}/members`, { cache: "no-store" }).then((r) => r.json()).then((data) => setMembers(data.members ?? []));
  }, [slug, canCreate, manager]);
  useEffect(() => { if (selectedId) void loadEnrollments(selectedId); }, [selectedId, loadEnrollments]);
  useEffect(() => {
    if (!manager || !studentId) { setSourceEnrollments([]); return; }
    void fetch(`/api/centres/${encodeURIComponent(slug)}/enrollments?studentMembershipId=${encodeURIComponent(studentId)}`, { cache: "no-store" }).then((r) => r.json()).then((data) => setSourceEnrollments(data.enrollments ?? []));
  }, [manager, slug, studentId]);

  async function mutate(path: string, method: "POST" | "PATCH", body: object, success: string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không lưu được thay đổi");
      setMessage(success); await load(); if (selectedId) await loadEnrollments(selectedId);
      return data;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được thay đổi"); return null; }
    finally { setBusy(false); }
  }
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = await mutate(base, "POST", { name, courseId, teacherMembershipId: manager ? teacherId : actorMembershipId, scheduleNote }, "Đã tạo lớp học.");
    if (data) { setName(""); setScheduleNote(""); setSelectedId(data.class.id); }
  }
  async function enroll(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = await mutate(`${base}/${encodeURIComponent(selectedId)}/enrollments`, "POST", { studentMembershipId: studentId, ...(transferFromId ? { fromEnrollmentId: transferFromId, reason: "Chuyển lớp" } : {}) }, transferFromId ? "Đã chuyển lớp và giữ lịch sử ghi danh cũ." : "Đã ghi danh học viên.");
    if (data) { setStudentId(""); setTransferFromId(""); }
  }
  const selected = classes.find((cls) => cls.id === selectedId);
  const published = courses.filter((course) => course.publishedRevisionId);
  const teachers = members.filter((member) => member.status === "ACTIVE" && ["OWNER", "TEACHER"].includes(member.role));
  const students = members.filter((member) => member.status === "ACTIVE" && member.role === "STUDENT");
  return <main className="px-5 py-8 sm:px-8"><div className="mx-auto max-w-6xl space-y-6">
    <header><p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · Workspace</p><h1 className="mt-2 text-3xl font-extrabold">Lớp học</h1><p className="mt-2 text-sm text-on-surface-variant">{actorRole === "TEACHER" ? "Bạn chỉ thấy lớp được phân công." : actorRole === "STUDENT" ? "Bạn chỉ thấy lớp đã ghi danh." : "Mỗi lớp gắn một khóa học đã xuất bản và một giáo viên trong centre."}</p></header>
    {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{message}</p>}
    {canCreate && <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><h2 className="text-lg font-bold">Tạo lớp</h2>{published.length === 0 ? <p className="mt-3 text-sm text-on-surface-variant">Cần xuất bản ít nhất một khóa học trước khi mở lớp. <Link className="font-bold text-primary underline" href={`/centres/${slug}/courses`}>Mở khóa học</Link></p> : <form onSubmit={(event) => void create(event)} className="mt-5 grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-sm font-semibold">Tên lớp<input required minLength={2} maxLength={160} value={name} onChange={(event) => setName(event.target.value)} className="min-h-11 rounded-xl border border-outline-variant/40 bg-white px-3 font-normal" /></label><label className="grid gap-2 text-sm font-semibold">Khóa học<select required value={courseId} onChange={(event) => setCourseId(event.target.value)} className="min-h-11 rounded-xl border border-outline-variant/40 bg-white px-3 font-normal"><option value="">Chọn khóa đã xuất bản</option>{published.map((course) => <option key={course.id} value={course.id}>{course.title} · {course.languageCode}</option>)}</select></label>{manager && <label className="grid gap-2 text-sm font-semibold">Giáo viên<select required value={teacherId} onChange={(event) => setTeacherId(event.target.value)} className="min-h-11 rounded-xl border border-outline-variant/40 bg-white px-3 font-normal"><option value="">Chọn giáo viên</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.user?.name || teacher.inviteEmail}</option>)}</select></label>}<label className="grid gap-2 text-sm font-semibold">Lịch dự kiến<input maxLength={500} value={scheduleNote} onChange={(event) => setScheduleNote(event.target.value)} placeholder="VD: Thứ 2, 4 · 19:00" className="min-h-11 rounded-xl border border-outline-variant/40 bg-white px-3 font-normal" /></label><div className="sm:col-span-2"><button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-on-primary disabled:opacity-50">{busy ? "Đang lưu…" : "Tạo lớp"}</button></div></form>}</section>}
    <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><h2 className="text-lg font-bold">Danh sách lớp <span className="text-sm font-normal text-on-surface-variant">({classes.length})</span></h2><div className="mt-4 grid gap-3 md:grid-cols-2">{loading ? <p role="status">Đang tải lớp…</p> : classes.length === 0 ? <p className="text-sm text-on-surface-variant">Chưa có lớp trong phạm vi của bạn.</p> : classes.map((cls) => <button key={cls.id} type="button" onClick={() => setSelectedId(cls.id)} aria-pressed={selectedId === cls.id} className={`min-h-28 rounded-xl border p-4 text-left transition-colors ${selectedId === cls.id ? "border-primary bg-primary-container/30" : "border-outline-variant/20 hover:bg-surface-container-low"}`}><span className="flex items-start justify-between gap-2"><strong>{cls.name}</strong><span className="rounded-full bg-surface-container px-2 py-1 text-xs">{cls.status === "ACTIVE" ? "Đang mở" : "Đã kết thúc"}</span></span><span className="mt-2 block text-sm text-on-surface-variant">{cls.course.title} · {cls.course.languageCode}</span><span className="mt-1 block text-xs text-on-surface-variant">{cls.teacher.user?.name || cls.teacher.inviteEmail} · {cls._count.enrollments} ghi danh active</span></button>)}</div></section>
    {selected && <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Chi tiết lớp</p><h2 className="mt-1 text-2xl font-bold">{selected.name}</h2><p className="mt-2 text-sm text-on-surface-variant">{selected.course.title} · Giáo viên: {selected.teacher.user?.name || selected.teacher.inviteEmail}</p><p className="mt-1 text-sm text-on-surface-variant">{selected.scheduleNote || "Chưa có lịch dự kiến"}</p></div>{manager && <button disabled={busy} onClick={() => void mutate(`${base}/${encodeURIComponent(selected.id)}`, "PATCH", { action: selected.status === "ACTIVE" ? "close" : "reopen" }, selected.status === "ACTIVE" ? "Đã kết thúc lớp, lịch sử vẫn được giữ." : "Đã mở lại lớp.")} className="min-h-11 rounded-xl border border-primary/30 px-4 text-sm font-bold text-primary disabled:opacity-50">{selected.status === "ACTIVE" ? "Kết thúc lớp" : "Mở lại lớp"}</button>}</div>
      {manager && selected.status === "ACTIVE" && <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <form onSubmit={(event) => void enroll(event)} className="rounded-xl bg-surface-container-low p-4">
          <h3 className="font-bold">Ghi danh hoặc chuyển lớp</h3>
          <p className="mt-1 text-xs text-on-surface-variant">Học viên cần membership active. Chuyển lớp giữ lịch sử ghi danh cũ.</p>
          <label className="mt-4 grid gap-2 text-sm font-semibold">Học viên<select required value={studentId} onChange={(event) => { setStudentId(event.target.value); setTransferFromId(""); }} className="min-h-11 rounded-xl border border-outline-variant/40 bg-white px-3 font-normal"><option value="">Chọn học viên</option>{students.map((student) => <option key={student.id} value={student.id}>{student.user?.name || student.inviteEmail}</option>)}</select></label>
          <label className="mt-3 grid gap-2 text-sm font-semibold">Chuyển từ lớp khác (tùy chọn)<select value={transferFromId} onChange={(event) => setTransferFromId(event.target.value)} className="min-h-11 rounded-xl border border-outline-variant/40 bg-white px-3 font-normal"><option value="">Ghi danh mới</option>{sourceEnrollments.filter((enrollment) => enrollment.classId !== selected.id).map((enrollment) => <option key={enrollment.id} value={enrollment.id}>{enrollment.class.name}</option>)}</select></label>
          <button type="submit" disabled={busy || students.length === 0} className="mt-4 min-h-11 rounded-xl bg-primary px-4 text-sm font-bold text-on-primary disabled:opacity-50">{busy ? "Đang lưu…" : transferFromId ? "Chuyển lớp" : "Ghi danh"}</button>
        </form>
        <div className="rounded-xl bg-surface-container-low p-4"><h3 className="font-bold">Phân công giáo viên</h3><p className="mt-1 text-xs text-on-surface-variant">Chỉ Owner hoặc Admin được đổi giáo viên của lớp.</p><label className="mt-4 grid gap-2 text-sm font-semibold">Giáo viên<select key={selected.id} defaultValue={selected.teacher.id} onChange={(event) => void mutate(`${base}/${encodeURIComponent(selected.id)}`, "PATCH", { action: "assign_teacher", teacherMembershipId: event.target.value }, "Đã đổi giáo viên phụ trách.")} className="min-h-11 rounded-xl border border-outline-variant/40 bg-white px-3 font-normal">{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.user?.name || teacher.inviteEmail}</option>)}</select></label></div>
      </div>}
      {(manager || actorRole === "TEACHER") && <div className="mt-6"><h3 className="font-bold">Ghi danh trong lớp</h3><div className="mt-3 space-y-2">{enrollments.length === 0 ? <p className="text-sm text-on-surface-variant">Chưa có học viên ghi danh.</p> : enrollments.map((enrollment) => <div key={enrollment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant/20 p-3"><div><p className="text-sm font-semibold">{enrollment.student.user?.name || enrollment.student.inviteEmail}</p><p className="text-xs text-on-surface-variant">{enrollment.status === "ACTIVE" ? "Đang học" : enrollment.status === "WITHDRAWN" ? "Đã rút" : "Đã hoàn thành"} · Vào lớp {new Date(enrollment.joinedAt).toLocaleDateString("vi-VN")}</p></div>{manager && enrollment.status === "ACTIVE" && <button disabled={busy} onClick={() => { const reason = window.prompt("Lý do rút lớp (bắt buộc):"); if (reason?.trim()) void mutate(`${base}/${encodeURIComponent(selected.id)}/enrollments/${encodeURIComponent(enrollment.id)}`, "PATCH", { action: "withdraw", reason }, "Đã rút lớp, lịch sử được giữ."); }} className="min-h-11 rounded-xl border border-red-300 px-3 text-sm font-semibold text-red-700 disabled:opacity-50">Rút lớp</button>}</div>)}</div></div>}
    </section>}
  </div></main>;
}
