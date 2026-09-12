"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LevelIcon } from "@/components/LevelIcon";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Schedule {
  id: string; dayOfWeek: number; startTime: string;
  endTime: string; location: string | null; isOnline: boolean;
}
interface ScheduleException {
  id: string; scheduleId: string; date: string; cancelReason: string | null;
  makeupSession: {
    id: string; date: string; startTime: string; endTime: string;
    location: string | null; isOnline: boolean;
  } | null;
}
interface Member {
  id: string; name: string; email: string;
  image: string | null; xp: number; level: string; streakDays: number;
  joinedAt: string; classXp: number; classRank: number;
}
interface ClassLeaderboardEntry {
  memberId: string; userId: string; name: string; image: string | null;
  level: string; streakDays: number; joinedAt: string; xp: number; rank: number;
}
interface ClassDetail {
  id: string; name: string; joinCode: string;
  scheduleNote: string | null;
  isActive: boolean;
  closedAt: string | null;
  course: { id: string; title: string; hskLevel: string } | null;
  schedules: Schedule[];
  scheduleExceptions: ScheduleException[];
  members: Member[];
  leaderboard: ClassLeaderboardEntry[];
  stats: { totalStudents: number; totalSessions: number; doneSessions: number; remainingSessions: number };
}
interface TimelineLesson {
  id: string; title: string; titleChinese: string | null;
  pinyin: string | null; durationMins: number; sortOrder: number;
  isCompleted: boolean; completedAt: string | null; note: string | null;
}
interface TimelineChapter {
  id: string; title: string; sortOrder: number;
  lessons: TimelineLesson[];
}
interface CourseOption {
  id: string; title: string; hskLevel: string;
}
interface SupplementaryCourse extends CourseOption {
  description: string | null; thumbnail: string | null; isPublished: boolean;
  totalChapters: number; totalLessons: number;
}

// dayOfWeek: 1=T2 2=T3 3=T4 4=T5 5=T6 6=T7 7=CN
const DAY = ["","Thứ 2","Thứ 3","Thứ 4","Thứ 5","Thứ 6","Thứ 7","Chủ Nhật"];

function shortDayLabel(dayOfWeek: number) {
  return dayOfWeek === 7 ? "CN" : `T${dayOfWeek + 1}`;
}

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse bg-surface-container rounded-xl ${className}`} />;
}

function dateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// ─── Add Schedule Modal ───────────────────────────────────────────────────────
function AddScheduleModal({ classId, onClose, onSaved }: {
  classId: string; onClose: () => void; onSaved: () => void;
}) {
  const [form, setForm] = useState({
    dayOfWeek: 1, startTime: "08:00", endTime: "10:00",
    location: "", isOnline: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setSaving(true);
    setError("");
    const res = await fetch(`/api/admin/classes/${classId}/schedules`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Không lưu được lịch học");
      setSaving(false);
      return;
    }
    setSaving(false);
    onSaved(); onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-surface-container-lowest rounded-2xl shadow-2xl w-full max-w-md border border-outline-variant/20">
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/10">
          <h2 className="font-bold text-on-surface">Thêm buổi học</h2>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-container">
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>
        <div className="p-6 space-y-4">
          {error && <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg">{error}</p>}
          <div>
            <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Thứ trong tuần</label>
            <select value={form.dayOfWeek} onChange={e => setForm(f => ({ ...f, dayOfWeek: +e.target.value }))}
              className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary">
              <option value={1}>Thứ 2</option>
              <option value={2}>Thứ 3</option>
              <option value={3}>Thứ 4</option>
              <option value={4}>Thứ 5</option>
              <option value={5}>Thứ 6</option>
              <option value={6}>Thứ 7</option>
              <option value={7}>Chủ Nhật</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Bắt đầu</label>
              <input type="time" value={form.startTime} onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))}
                className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary" />
            </div>
            <div>
              <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Kết thúc</label>
              <input type="time" value={form.endTime} onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))}
                className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary" />
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Địa điểm / Link</label>
            <input value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
              placeholder={form.isOnline ? "Zoom ID: 882..." : "Phòng học A102"}
              className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary" />
          </div>
          <button onClick={() => setForm(f => ({ ...f, isOnline: !f.isOnline }))}
            className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl border-2 transition-all text-sm font-semibold
              ${form.isOnline ? "border-primary bg-primary/5 text-primary" : "border-outline-variant/30 text-on-surface-variant"}`}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>{form.isOnline ? "videocam" : "location_on"}</span>
            {form.isOnline ? "Học trực tuyến (Online)" : "Học tại chỗ (Offline)"}
          </button>
        </div>
        <div className="px-6 py-4 border-t border-outline-variant/10 flex justify-end gap-3">
          <button onClick={onClose} className="px-5 py-2.5 border border-outline-variant/40 rounded-xl text-sm font-bold text-on-surface hover:bg-surface-container">Huỷ</button>
          <button onClick={submit} disabled={saving}
            className="px-5 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-bold hover:brightness-110 disabled:opacity-50">
            {saving ? "Đang lưu..." : "Thêm buổi học"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ScheduleExceptionModal({ classId, schedule, onClose, onSaved }: {
  classId: string; schedule: Schedule; onClose: () => void; onSaved: () => void;
}) {
  const [cancelledDate, setCancelledDate] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [hasMakeup, setHasMakeup] = useState(false);
  const [makeup, setMakeup] = useState({
    date: "", startTime: schedule.startTime, endTime: schedule.endTime,
    location: schedule.location ?? "", isOnline: schedule.isOnline,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!cancelledDate) {
      setError("Vui lòng chọn ngày nghỉ");
      return;
    }
    setSaving(true);
    setError("");
    const res = await fetch(`/api/admin/classes/${classId}/schedule-exceptions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scheduleId: schedule.id,
        cancelledDate,
        cancelReason,
        makeup: hasMakeup ? makeup : null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Không lưu được ngày nghỉ");
      setSaving(false);
      return;
    }
    await onSaved();
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-surface-container-lowest rounded-2xl shadow-2xl w-full max-w-lg border border-outline-variant/20 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/10 sticky top-0 bg-surface-container-lowest">
          <div>
            <h2 className="font-bold text-on-surface">Báo ngày nghỉ</h2>
            <p className="text-xs text-on-surface-variant mt-0.5">{DAY[schedule.dayOfWeek]} · {schedule.startTime}–{schedule.endTime}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-container">
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>
        <div className="p-6 space-y-4">
          {error && <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg">{error}</p>}
          <div>
            <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Ngày nghỉ</label>
            <input type="date" value={cancelledDate} min={dateInputValue(new Date())}
              onChange={e => setCancelledDate(e.target.value)}
              className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary" />
            <p className="text-xs text-on-surface-variant mt-1.5">Ngày đã chọn phải đúng {DAY[schedule.dayOfWeek]}.</p>
          </div>
          <div>
            <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Lý do (không bắt buộc)</label>
            <input value={cancelReason} onChange={e => setCancelReason(e.target.value)} maxLength={500}
              placeholder="Ví dụ: Nghỉ lễ, giáo viên bận..."
              className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary" />
          </div>
          <button type="button" onClick={() => setHasMakeup(value => !value)}
            className={`w-full flex items-center gap-3 rounded-xl border-2 px-4 py-3 text-sm font-semibold transition-all ${hasMakeup ? "border-secondary bg-secondary/5 text-secondary" : "border-outline-variant/30 text-on-surface-variant"}`}>
            <span className="material-symbols-outlined" style={{ fontSize: 19 }}>{hasMakeup ? "event_available" : "event_busy"}</span>
            {hasMakeup ? "Có sắp xếp ngày học bù" : "Không có ngày học bù"}
          </button>
          {hasMakeup && (
            <div className="rounded-2xl bg-secondary/5 border border-secondary/20 p-4 space-y-4">
              <div>
                <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Ngày học bù</label>
                <input type="date" value={makeup.date} min={cancelledDate || dateInputValue(new Date())}
                  onChange={e => setMakeup(value => ({ ...value, date: e.target.value }))}
                  className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-secondary bg-surface-container-lowest" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="time" value={makeup.startTime} onChange={e => setMakeup(value => ({ ...value, startTime: e.target.value }))}
                  className="border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-secondary bg-surface-container-lowest" />
                <input type="time" value={makeup.endTime} onChange={e => setMakeup(value => ({ ...value, endTime: e.target.value }))}
                  className="border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-secondary bg-surface-container-lowest" />
              </div>
              <input value={makeup.location} onChange={e => setMakeup(value => ({ ...value, location: e.target.value }))}
                placeholder="Địa điểm / link học bù"
                className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-secondary bg-surface-container-lowest" />
              <button type="button" onClick={() => setMakeup(value => ({ ...value, isOnline: !value.isOnline }))}
                className="text-xs font-semibold text-secondary flex items-center gap-1.5">
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>{makeup.isOnline ? "videocam" : "location_on"}</span>
                {makeup.isOnline ? "Học bù trực tuyến" : "Học bù tại chỗ"}
              </button>
            </div>
          )}
        </div>
        <div className="px-6 py-4 border-t border-outline-variant/10 flex justify-end gap-3">
          <button onClick={onClose} disabled={saving} className="px-5 py-2.5 border border-outline-variant/40 rounded-xl text-sm font-bold">Huỷ</button>
          <button onClick={submit} disabled={saving} className="px-5 py-2.5 bg-error text-white rounded-xl text-sm font-bold disabled:opacity-50">
            {saving ? "Đang lưu..." : "Xác nhận ngày nghỉ"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Edit Class Modal ────────────────────────────────────────────────────────
function EditClassModal({ classData, onClose, onSaved }: {
  classData: ClassDetail; onClose: () => void; onSaved: () => void;
}) {
  const [name, setName] = useState(classData.name);
  const [courseId, setCourseId] = useState(classData.course?.id ?? "");
  const [scheduleNote, setScheduleNote] = useState(classData.scheduleNote ?? "");
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/admin/courses")
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setCourses(data.courses ?? []);
      })
      .catch(() => {
        if (!cancelled) setCourses([]);
      });
    return () => { cancelled = true; };
  }, []);

  const submit = async () => {
    if (!name.trim()) {
      setError("Tên lớp là bắt buộc");
      return;
    }

    setSaving(true);
    setError("");
    const res = await fetch(`/api/admin/classes/${classData.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        courseId: courseId || null,
        scheduleNote,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Không cập nhật được lớp học");
      setSaving(false);
      return;
    }

    setSaving(false);
    onSaved();
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-surface-container-lowest rounded-2xl shadow-2xl w-full max-w-md border border-outline-variant/20">
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/10">
          <h2 className="font-bold text-on-surface">Chỉnh sửa lớp học</h2>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-container">
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg">{error}</p>}
          <div>
            <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Tên lớp</label>
            <input value={name} onChange={e => setName(e.target.value)}
              className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary" />
          </div>
          <div>
            <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Khoá học liên kết</label>
            <select value={courseId} onChange={e => setCourseId(e.target.value)}
              className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary">
              <option value="">Không liên kết khoá học</option>
              {courses.map(course => (
                <option key={course.id} value={course.id}>[{course.hskLevel}] {course.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Ghi chú lịch học</label>
            <input value={scheduleNote} onChange={e => setScheduleNote(e.target.value)}
              placeholder="VD: Tối thứ 3, thứ 7"
              className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary" />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-outline-variant/10 flex justify-end gap-3">
          <button onClick={onClose}
            className="px-5 py-2.5 border border-outline-variant/40 rounded-xl text-sm font-bold text-on-surface hover:bg-surface-container">
            Huỷ
          </button>
          <button onClick={submit} disabled={saving}
            className="px-5 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-bold hover:brightness-110 disabled:opacity-50">
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Add Member Modal ─────────────────────────────────────────────────────────
function AddMemberModal({ classId, onClose, onSaved }: {
  classId: string; onClose: () => void; onSaved: () => void;
}) {
  const [email,   setEmail]   = useState("");
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState("");

  const submit = async () => {
    if (!email.trim()) { setError("Nhập email học sinh"); return; }
    setSaving(true);
    const res  = await fetch(`/api/admin/classes/${classId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error ?? "Lỗi"); setSaving(false); return; }
    onSaved(); onClose();
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-surface-container-lowest rounded-2xl shadow-2xl w-full max-w-sm border border-outline-variant/20">
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/10">
          <h2 className="font-bold text-on-surface">Thêm học sinh</h2>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-container">
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>
        <div className="p-6 space-y-4">
          {error && <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg">{error}</p>}
          <div>
            <label className="text-xs font-bold text-on-surface-variant uppercase mb-1.5 block">Email học sinh</label>
            <input value={email} onChange={e => setEmail(e.target.value)}
              onKeyDown={e => e.key === "Enter" && submit()}
              placeholder="email@example.com"
              className="w-full border border-outline-variant/30 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary" />
          </div>
        </div>
        <div className="px-6 py-4 border-t border-outline-variant/10 flex justify-end gap-3">
          <button onClick={onClose} className="px-5 py-2.5 border border-outline-variant/40 rounded-xl text-sm font-bold text-on-surface hover:bg-surface-container">Huỷ</button>
          <button onClick={submit} disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 bg-secondary text-white rounded-xl text-sm font-bold hover:brightness-110 disabled:opacity-50">
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>person_add</span>
            {saving ? "Đang thêm..." : "Thêm học sinh"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
function RemoveMemberModal({ member, removing, error, onClose, onConfirm }: {
  member: Member;
  removing: boolean;
  error: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-member-title"
        className="bg-surface-container-lowest rounded-2xl shadow-2xl w-full max-w-md border border-outline-variant/20"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/10">
          <h2 id="remove-member-title" className="font-bold text-on-surface">Xóa học sinh khỏi lớp?</h2>
          <button
            onClick={onClose}
            disabled={removing}
            aria-label="Đóng"
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-container disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>

        <div className="p-6">
          <div className="flex items-center gap-3 p-3 bg-surface-container rounded-xl">
            <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center flex-shrink-0 text-on-primary text-sm font-bold overflow-hidden">
              {member.image
                ? <img src={member.image} alt="" className="w-full h-full object-cover" />
                : member.name.split(" ").pop()?.[0]?.toUpperCase() ?? "?"}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-on-surface truncate">{member.name}</p>
              <p className="text-xs text-on-surface-variant truncate">{member.email}</p>
            </div>
          </div>
          <p className="text-sm text-on-surface-variant mt-4">
            Học sinh sẽ không còn truy cập lớp này. Tài khoản và dữ liệu học tập của học sinh vẫn được giữ lại.
          </p>
          {error && <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg mt-4">{error}</p>}
        </div>

        <div className="px-6 py-4 border-t border-outline-variant/10 flex justify-end gap-3">
          <button
            onClick={onClose}
            disabled={removing}
            className="px-5 py-2.5 border border-outline-variant/40 rounded-xl text-sm font-bold text-on-surface hover:bg-surface-container disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            onClick={onConfirm}
            disabled={removing}
            className="flex items-center gap-2 px-5 py-2.5 bg-error text-white rounded-xl text-sm font-bold hover:brightness-110 disabled:opacity-50"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 17 }}>person_remove</span>
            {removing ? "Đang xóa..." : "Xóa khỏi lớp"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ClassDetailPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = use(params);
  const [cls,         setCls]         = useState<ClassDetail | null>(null);
  const [loading,      setLoading]      = useState(true);
  const [tab,          setTab]          = useState<"info" | "schedule" | "students" | "leaderboard" | "timeline" | "supplementary">("info");
  const [modal,        setModal]        = useState<"schedule" | "member" | "edit" | null>(null);
  const [exceptionSchedule, setExceptionSchedule] = useState<Schedule | null>(null);
  const [memberSearch, setMemberSearch] = useState("");
  const [timeline,    setTimeline]     = useState<TimelineChapter[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [toggling,    setToggling]     = useState<string | null>(null); // lessonId đang toggle
  const [supplementaryCourses, setSupplementaryCourses] = useState<SupplementaryCourse[]>([]);
  const [courseOptions, setCourseOptions] = useState<CourseOption[]>([]);
  const [selectedSupplementaryId, setSelectedSupplementaryId] = useState<string | null>(null);
  const [supplementaryTimeline, setSupplementaryTimeline] = useState<TimelineChapter[]>([]);
  const [supplementaryLoading, setSupplementaryLoading] = useState(false);
  const [supplementaryCourseId, setSupplementaryCourseId] = useState("");
  const [savingSupplementary, setSavingSupplementary] = useState(false);
  const [deleting,    setDeleting]     = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<Member | null>(null);
  const [removingMember, setRemovingMember] = useState(false);
  const [removeMemberError, setRemoveMemberError] = useState("");

  const fetchClass = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/admin/classes/${classId}`);
    const data = await res.json().catch(() => ({}));
    setCls(res.ok ? data.class : null);
    setLoading(false);
  }, [classId]);

  useEffect(() => {
    void fetchClass();
  }, [fetchClass]);

  const fetchTimeline = useCallback(async () => {
    setTimelineLoading(true);
    const res = await fetch(`/api/admin/classes/${classId}/lessons`);
    const data = await res.json().catch(() => ({}));
    setTimeline(res.ok ? data.chapters ?? [] : []);
    setTimelineLoading(false);
  }, [classId]);

  useEffect(() => {
    if (tab === "timeline") void fetchTimeline();
  }, [tab, fetchTimeline]);

  const fetchSupplementary = useCallback(async () => {
    setSupplementaryLoading(true);
    const [linkedRes, optionsRes] = await Promise.all([
      fetch(`/api/admin/classes/${classId}/supplementary-courses`),
      fetch("/api/admin/courses"),
    ]);
    const [linked, options] = await Promise.all([
      linkedRes.json().catch(() => ({})),
      optionsRes.json().catch(() => ({})),
    ]);
    setSupplementaryCourses(linkedRes.ok ? linked.courses ?? [] : []);
    setCourseOptions(optionsRes.ok ? options.courses ?? [] : []);
    setSupplementaryLoading(false);
  }, [classId]);

  useEffect(() => {
    if (tab === "supplementary") void fetchSupplementary();
  }, [tab, fetchSupplementary]);

  const openSupplementaryCourse = async (courseId: string) => {
    setSelectedSupplementaryId(courseId);
    setSupplementaryLoading(true);
    const res = await fetch(`/api/admin/classes/${classId}/lessons?courseId=${encodeURIComponent(courseId)}`);
    const data = await res.json().catch(() => ({}));
    setSupplementaryTimeline(res.ok ? data.chapters ?? [] : []);
    setSupplementaryLoading(false);
  };

  const addSupplementaryCourse = async () => {
    if (!supplementaryCourseId) return;
    setSavingSupplementary(true);
    const res = await fetch(`/api/admin/classes/${classId}/supplementary-courses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseId: supplementaryCourseId }),
    });
    const data = await res.json().catch(() => ({}));
    setSavingSupplementary(false);
    if (!res.ok) return alert(data.error ?? "Không thêm được khoá học");
    setSupplementaryCourseId("");
    await fetchSupplementary();
  };

  const removeSupplementaryCourse = async (course: SupplementaryCourse) => {
    if (!confirm(`Gỡ khoá học “${course.title}”? Tiến độ đã dạy của khoá này trong lớp sẽ bị xoá.`)) return;
    const res = await fetch(`/api/admin/classes/${classId}/supplementary-courses`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseId: course.id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return alert(data.error ?? "Không gỡ được khoá học");
    if (selectedSupplementaryId === course.id) {
      setSelectedSupplementaryId(null);
      setSupplementaryTimeline([]);
    }
    await fetchSupplementary();
  };

  const toggleLesson = async (lessonId: string, currentCompleted: boolean) => {
    setToggling(lessonId);
    try {
      const res = await fetch(`/api/admin/classes/${classId}/lessons`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId, completed: !currentCompleted }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(data.error ?? "Không cập nhật được tiến độ bài học");
        return;
      }
      setTimeline(prev => prev.map(ch =>
        ({ ...ch, lessons: ch.lessons.map(l =>
          l.id === lessonId ? { ...l, isCompleted: !currentCompleted, completedAt: !currentCompleted ? new Date().toISOString() : null } : l
        )})
      ));
      setSupplementaryTimeline(prev => prev.map(ch =>
        ({ ...ch, lessons: ch.lessons.map(l =>
          l.id === lessonId ? { ...l, isCompleted: !currentCompleted, completedAt: !currentCompleted ? new Date().toISOString() : null } : l
        )})
      ));
    } finally {
      setToggling(null);
    }
  };

  const deleteSchedule = async (scheduleId: string) => {
    if (!confirm("Xoá lịch học này?")) return;
    const res = await fetch(`/api/admin/classes/${classId}/schedules/${scheduleId}`, { method: "DELETE" });
    if (!res.ok) {
      alert("Không xoá được lịch học");
      return;
    }
    fetchClass();
  };

  const deleteScheduleException = async (sessionId: string) => {
    if (!confirm("Xoá thông báo nghỉ và ngày học bù liên quan?")) return;
    const res = await fetch(`/api/admin/classes/${classId}/schedule-exceptions/${sessionId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? "Không xoá được ngày nghỉ");
      return;
    }
    void fetchClass();
  };

  const removeMember = async () => {
    if (!memberToRemove || removingMember) return;

    setRemovingMember(true);
    setRemoveMemberError("");
    try {
      const res = await fetch(`/api/admin/classes/${classId}/members`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: memberToRemove.id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setRemoveMemberError(data.error ?? "Không xóa được học sinh khỏi lớp");
        return;
      }

      const removedUserId = memberToRemove.id;
      setCls(current => current ? {
        ...current,
        members: current.members.filter(member => member.id !== removedUserId),
        stats: {
          ...current.stats,
          totalStudents: Math.max(0, current.stats.totalStudents - 1),
        },
      } : current);
      setMemberToRemove(null);
    } catch {
      setRemoveMemberError("Không thể kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setRemovingMember(false);
    }
  };

  const copyJoinCode = () => {
    if (cls) navigator.clipboard.writeText(cls.joinCode);
  };

  const closeClass = async () => {
    if (!cls || deleting) return;
    if (!confirm(`Đóng lớp "${cls.name}"? Điểm leaderboard lớp sẽ được chốt tại thời điểm này.`)) return;

    setDeleting(true);
    const res = await fetch(`/api/admin/classes/${classId}/close`, { method: "POST" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? "Không đóng được lớp học");
      setDeleting(false);
      return;
    }
    await fetchClass();
    setDeleting(false);
  };

  const filteredMembers = cls?.members.filter(m =>
    memberSearch ? m.name.toLowerCase().includes(memberSearch.toLowerCase()) ||
      m.email.toLowerCase().includes(memberSearch.toLowerCase()) : true
  ) ?? [];

  const TABS = [
    { key: "info",     label: "Thông tin"  },
    { key: "schedule", label: "Lịch học"   },
    { key: "students", label: "Học sinh"   },
    { key: "leaderboard", label: "Leaderboard" },
    { key: "timeline", label: "Tiến độ"   },
    { key: "supplementary", label: "Kiến thức bổ sung" },
  ] as const;

  return (
    <div className="p-4 md:p-6">
      {modal === "schedule" && (
        <AddScheduleModal classId={classId} onClose={() => setModal(null)} onSaved={fetchClass} />
      )}
      {exceptionSchedule && (
        <ScheduleExceptionModal
          classId={classId}
          schedule={exceptionSchedule}
          onClose={() => setExceptionSchedule(null)}
          onSaved={fetchClass}
        />
      )}
      {modal === "member" && (
        <AddMemberModal classId={classId} onClose={() => setModal(null)} onSaved={fetchClass} />
      )}
      {modal === "edit" && cls && (
        <EditClassModal classData={cls} onClose={() => setModal(null)} onSaved={fetchClass} />
      )}
      {memberToRemove && (
        <RemoveMemberModal
          member={memberToRemove}
          removing={removingMember}
          error={removeMemberError}
          onClose={() => {
            if (removingMember) return;
            setMemberToRemove(null);
            setRemoveMemberError("");
          }}
          onConfirm={removeMember}
        />
      )}

      {/* Breadcrumb */}
      <nav className="text-xs text-on-surface-variant mb-4 flex items-center gap-1">
        <Link href="/admin/classes" className="hover:text-primary transition-colors">Classes</Link>
        <span className="material-symbols-outlined" style={{ fontSize: 14 }}>chevron_right</span>
        <span className="text-on-surface font-semibold truncate max-w-xs">
          {loading ? "..." : cls?.name}
        </span>
      </nav>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-6">
        <div>
          {loading
            ? <Skeleton className="h-9 w-72 mb-2" />
            : <h1 className="text-3xl font-extrabold text-on-surface">{cls?.name}</h1>
          }
          {cls?.course && (
            <div className="flex items-center gap-2 mt-1">
              <span className="chinese-text text-lg text-primary font-bold">{cls.course.title}</span>
              <span className={`text-xs px-2.5 py-1 rounded-full font-bold ${
                cls.isActive ? "bg-secondary/10 text-secondary" : "bg-surface-container-high text-on-surface-variant"
              }`}>{cls.isActive ? "ACTIVE" : "CLOSED"}</span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <button onClick={copyJoinCode} disabled={!cls?.isActive}
            className="flex items-center gap-2 border border-outline-variant/40 px-4 py-2.5 rounded-xl text-sm font-bold text-on-surface hover:bg-surface-container transition-all">
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>share</span>
            Copy mã lớp
          </button>
          <button onClick={() => setModal("edit")} disabled={!cls?.isActive}
            className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2.5 rounded-xl text-sm font-bold hover:brightness-110 transition-all disabled:opacity-50">
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
            Chỉnh sửa
          </button>
          {cls?.isActive && (
            <button onClick={closeClass} disabled={deleting}
              className="flex items-center gap-2 border border-error/30 text-error px-4 py-2.5 rounded-xl text-sm font-bold hover:bg-error/10 transition-all disabled:opacity-50">
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>lock</span>
              {deleting ? "Đang đóng..." : "Đóng lớp"}
            </button>
          )}
        </div>
      </div>

      {/* Main layout: left tabs + right sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left */}
        <div className="lg:col-span-2">
          {/* Tabs */}
          <div className="flex border-b border-outline-variant/20 mb-6 gap-1 overflow-x-auto">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`px-5 py-2.5 text-sm font-semibold border-b-2 transition-all
                  ${tab === t.key ? "border-primary text-primary" : "border-transparent text-on-surface-variant hover:text-on-surface"}`}>
                {t.label}
              </button>
            ))}
          </div>

          {/* ── Tab: Thông tin ── */}
          {tab === "info" && (
            <div className="space-y-5">
              {/* Basic info */}
              <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6">
                <h3 className="font-bold text-on-surface flex items-center gap-2 mb-4">
                  <span className="material-symbols-outlined text-primary" style={{ fontSize: 18 }}>info</span>
                  Thông tin lớp học
                </h3>
                {loading ? <Skeleton className="h-24 w-full" /> : (
                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1">Tên lớp</p>
                      <p className="text-sm font-semibold text-on-surface">{cls?.name}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1">Mã tham gia</p>
                      <div className="flex items-center gap-2">
                        <span className="text-xl font-extrabold text-primary tracking-widest">{cls?.joinCode}</span>
                        <button onClick={copyJoinCode}
                          className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-surface-container transition-colors">
                          <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 16 }}>content_copy</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Course link */}
              {cls?.course && (
                <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6">
                  <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-3">Khoá học liên kết</p>
                  <Link href={`/admin/content/courses/${cls.course.id}/edit`}
                    className="flex items-center gap-4 p-4 bg-surface-container rounded-xl hover:bg-surface-container-high transition-colors group">
                    <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center flex-shrink-0">
                      <span className="chinese-text text-xl font-bold text-primary">学</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-on-surface truncate">{cls.course.title}</p>
                      <p className="text-xs text-on-surface-variant mt-0.5">{cls.course.hskLevel}</p>
                    </div>
                    <span className="material-symbols-outlined text-on-surface-variant group-hover:text-primary transition-colors" style={{ fontSize: 20 }}>chevron_right</span>
                  </Link>
                </div>
              )}

              {/* Weekly schedule preview */}
              <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary" style={{ fontSize: 18 }}>calendar_month</span>
                    Lịch học hàng tuần
                  </h3>
                  <button onClick={() => setModal("schedule")} disabled={!cls?.isActive}
                    className="text-sm font-bold text-primary hover:underline flex items-center gap-1">
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>add</span>
                    Thêm buổi học
                  </button>
                </div>
                {loading ? <Skeleton className="h-20 w-full" /> : cls?.schedules.length === 0 ? (
                  <p className="text-sm text-on-surface-variant text-center py-4">Chưa có lịch học</p>
                ) : (
                  <div className="space-y-3">
                    {[...(cls?.schedules ?? [])].sort((a,b) => a.dayOfWeek - b.dayOfWeek).map(s => (
                      <div key={s.id} className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-primary/10 rounded-xl flex flex-col items-center justify-center flex-shrink-0">
                          <span className="text-[10px] font-bold text-primary leading-none">LỊCH</span>
                          <span className="text-sm font-extrabold text-primary leading-none">{shortDayLabel(s.dayOfWeek)}</span>
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-bold text-on-surface">{s.startTime} - {s.endTime}</p>
                          <p className="text-xs text-on-surface-variant">{s.location ?? (s.isOnline ? "Trực tuyến" : "—")}</p>
                        </div>
                        <div className="flex gap-1">
                          {s.isOnline && (
                            <span className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full font-bold">Online</span>
                          )}
                          <button onClick={() => deleteSchedule(s.id)} disabled={!cls?.isActive}
                            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-error/10 transition-colors">
                            <span className="material-symbols-outlined text-error/60 hover:text-error" style={{ fontSize: 16 }}>delete</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Tab: Lịch học ── */}
          {tab === "schedule" && (
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6">
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-bold text-on-surface">Lịch học hàng tuần</h3>
                <button onClick={() => setModal("schedule")} disabled={!cls?.isActive}
                  className="flex items-center gap-2 bg-primary text-on-primary px-4 py-2 rounded-xl text-sm font-bold hover:brightness-110 transition-all">
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>add</span>
                  Thêm buổi học
                </button>
              </div>

              {cls?.schedules.length === 0 ? (
                <div className="text-center py-12 border-2 border-dashed border-outline-variant/20 rounded-2xl">
                  <span className="material-symbols-outlined text-4xl text-on-surface-variant/20 block mb-2">calendar_month</span>
                  <p className="text-sm text-on-surface-variant mb-4">Chưa có lịch học nào</p>
                  <button onClick={() => setModal("schedule")} disabled={!cls?.isActive}
                    className="px-4 py-2 bg-primary text-on-primary rounded-xl text-sm font-bold hover:brightness-110">
                    Thêm buổi đầu tiên
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {[...(cls?.schedules ?? [])].sort((a,b) => a.dayOfWeek - b.dayOfWeek).map(s => (
                    <div key={s.id}
                      className="flex items-center gap-4 p-4 border border-outline-variant/20 rounded-2xl hover:border-primary/20 transition-colors">
                      <div className="w-12 h-12 bg-primary rounded-xl flex flex-col items-center justify-center flex-shrink-0">
                        <span className="text-[9px] font-bold text-white/70 leading-none">LỊCH</span>
                        <span className="text-lg font-extrabold text-white leading-none">{shortDayLabel(s.dayOfWeek)}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-on-surface">{DAY[s.dayOfWeek]} · {s.startTime} - {s.endTime}</p>
                        <p className="text-sm text-on-surface-variant mt-0.5 flex items-center gap-1.5">
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>
                            {s.isOnline ? "videocam" : "location_on"}
                          </span>
                          {s.location ?? (s.isOnline ? "Trực tuyến (Zoom)" : "Chưa có địa điểm")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {s.isOnline && (
                          <span className="text-xs px-2 py-1 bg-primary/10 text-primary rounded-lg font-bold">Trực tuyến</span>
                        )}
                        <button onClick={() => setExceptionSchedule(s)}
                          className="flex items-center gap-1.5 text-xs text-amber-700 border border-amber-300 hover:bg-amber-50 px-3 py-1.5 rounded-lg transition-all">
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>event_busy</span>
                          Báo nghỉ
                        </button>
                        <button onClick={() => deleteSchedule(s.id)} disabled={!cls?.isActive}
                          className="flex items-center gap-1.5 text-xs text-error/70 hover:text-error border border-error/20 hover:border-error/40 px-3 py-1.5 rounded-lg transition-all">
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>delete</span>
                          Xoá
                        </button>
                      </div>
                    </div>
                  ))}
                  {(cls?.scheduleExceptions.length ?? 0) > 0 && (
                    <div className="pt-3 mt-4 border-t border-outline-variant/20">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-3">Ngày nghỉ và lịch bù</h4>
                      <div className="space-y-2">
                        {cls?.scheduleExceptions.map(exception => (
                          <div key={exception.id} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-3">
                            <span className="material-symbols-outlined text-amber-700" style={{ fontSize: 20 }}>event_busy</span>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold text-on-surface">
                                Nghỉ {new Date(exception.date).toLocaleDateString("vi-VN")}
                              </p>
                              {exception.cancelReason && <p className="text-xs text-on-surface-variant mt-0.5">{exception.cancelReason}</p>}
                              {exception.makeupSession ? (
                                <p className="text-xs text-secondary font-semibold mt-1">
                                  Học bù {new Date(exception.makeupSession.date).toLocaleDateString("vi-VN")} · {exception.makeupSession.startTime}–{exception.makeupSession.endTime}
                                </p>
                              ) : (
                                <p className="text-xs text-on-surface-variant mt-1">Không có ngày học bù</p>
                              )}
                            </div>
                            <button onClick={() => void deleteScheduleException(exception.id)}
                              className="text-xs text-error hover:bg-error/10 rounded-lg px-3 py-1.5">Xoá</button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Tab: Học sinh ── */}
          {tab === "students" && (
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-on-surface">
                  Danh sách học sinh ({cls?.members.length ?? 0})
                </h3>
                <button onClick={() => setModal("member")} disabled={!cls?.isActive}
                  className="flex items-center gap-2 bg-secondary text-white px-4 py-2 rounded-xl text-sm font-bold hover:brightness-110 transition-all">
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>person_add</span>
                  Thêm học sinh
                </button>
              </div>

              {/* Search */}
              <div className="flex items-center gap-2 border border-outline-variant/30 rounded-xl px-3 py-2.5 mb-4 focus-within:border-primary transition-colors">
                <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 18 }}>search</span>
                <input value={memberSearch} onChange={e => setMemberSearch(e.target.value)}
                  placeholder="Tìm bằng email hoặc tên..."
                  className="flex-1 text-sm outline-none bg-transparent text-on-surface" />
              </div>

              {filteredMembers.length === 0 ? (
                <div className="text-center py-10">
                  <span className="material-symbols-outlined text-4xl text-on-surface-variant/20 block mb-2">group</span>
                  <p className="text-sm text-on-surface-variant">
                    {memberSearch ? "Không tìm thấy học sinh" : "Lớp chưa có học sinh"}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredMembers.map(m => (
                    <div key={m.id}
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-surface-container transition-colors group">
                      <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center flex-shrink-0 text-on-primary text-sm font-bold overflow-hidden">
                        {m.image
                          ? <img src={m.image} alt="" className="w-full h-full object-cover" />
                          : m.name.split(" ").pop()?.[0]?.toUpperCase() ?? "?"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-on-surface truncate">{m.name}</p>
                        <p className="text-xs text-on-surface-variant truncate">{m.email}</p>
                      </div>
                      <div className="hidden md:flex items-center gap-2 text-xs text-on-surface-variant">
                        <LevelIcon level={m.level} size={18} />
                        <span className="flex items-center gap-0.5">
                          <span className="material-symbols-outlined text-tertiary" style={{ fontSize: 12 }}>local_fire_department</span>
                          {m.streakDays}
                        </span>
                      </div>
                      <button
                        disabled={!cls?.isActive}
                        onClick={() => {
                          setMemberToRemove(m);
                          setRemoveMemberError("");
                        }}
                        aria-label={`Xóa ${m.name} khỏi lớp`}
                        title="Xóa khỏi lớp"
                        className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-error hover:bg-error/10 transition-colors"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>person_remove</span>
                        <span className="hidden sm:inline text-xs font-bold">Xóa khỏi lớp</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Tab: Leaderboard lớp ── */}
          {tab === "leaderboard" && (
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-5 border-b border-outline-variant/10">
                <div>
                  <h3 className="font-bold text-on-surface">Leaderboard lớp học</h3>
                  <p className="text-xs text-on-surface-variant mt-1">
                    XP được tính từ lúc học viên vào lớp
                    {cls?.isActive ? " đến hiện tại." : " đến khi lớp đóng."}
                  </p>
                </div>
                <span className={`text-xs px-3 py-1.5 rounded-full font-bold ${
                  cls?.isActive ? "bg-secondary/10 text-secondary" : "bg-surface-container-high text-on-surface-variant"
                }`}>
                  {cls?.isActive ? "Đang cập nhật" : `Đã chốt ${cls?.closedAt ? new Date(cls.closedAt).toLocaleDateString("vi-VN") : ""}`}
                </span>
              </div>

              {(cls?.leaderboard.length ?? 0) === 0 ? (
                <div className="text-center py-12">
                  <span className="material-symbols-outlined text-5xl text-on-surface-variant/20 block mb-3">leaderboard</span>
                  <p className="text-sm text-on-surface-variant">Lớp chưa có học viên để xếp hạng</p>
                </div>
              ) : (
                <div className="divide-y divide-outline-variant/10">
                  {cls?.leaderboard.map((entry) => (
                    <div key={entry.memberId} className="flex items-center gap-4 px-5 py-4">
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-sm font-extrabold ${
                        entry.rank <= 3 ? "bg-tertiary/15 text-tertiary" : "bg-surface-container text-on-surface-variant"
                      }`}>
                        #{entry.rank}
                      </div>
                      <div className="w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center overflow-hidden text-sm font-bold">
                        {entry.image
                          ? <img src={entry.image} alt="" className="w-full h-full object-cover" />
                          : entry.name.split(" ").pop()?.[0]?.toUpperCase() ?? "?"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-sm font-bold text-on-surface truncate">{entry.name}</p>
                          <LevelIcon level={entry.level} size={18} />
                        </div>
                        <p className="text-xs text-on-surface-variant">
                          Vào lớp {new Date(entry.joinedAt).toLocaleDateString("vi-VN")}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-extrabold text-primary">{entry.xp.toLocaleString("vi-VN")} XP</p>
                        <p className="text-[11px] text-on-surface-variant">trong lớp</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Tab: Tiến độ bài học ── */}
          {tab === "timeline" && (
            <div>
              {!cls?.course ? (
                <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-12 text-center">
                  <span className="material-symbols-outlined text-5xl text-on-surface-variant/20 block mb-4">school</span>
                  <p className="text-on-surface font-bold mb-1">Lớp chưa liên kết khoá học</p>
                  <p className="text-sm text-on-surface-variant mb-4">Liên kết khoá học ở tab Thông tin để xem tiến độ bài học</p>
                  <Link href={`/admin/content/courses`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-bold hover:brightness-110 transition-all">
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>library_books</span>
                    Quản lý khoá học
                  </Link>
                </div>
              ) : timelineLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map(i => <Skeleton key={i} className="h-24 w-full" />)}
                </div>
              ) : timeline.length === 0 ? (
                <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-12 text-center">
                  <span className="material-symbols-outlined text-5xl text-on-surface-variant/20 block mb-4">article</span>
                  <p className="text-on-surface font-bold mb-1">Khoá học chưa có bài học nào</p>
                  <Link href={`/admin/content/courses/${cls.course.id}/edit`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-bold hover:brightness-110 transition-all">
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
                    Chỉnh sửa khoá học
                  </Link>
                </div>
              ) : (
                <div className="space-y-6">
                  {timeline.map((chapter, ci) => {
                    const totalLessons = chapter.lessons.length;
                    const completedLessons = chapter.lessons.filter(l => l.isCompleted).length;
                    const progressPct = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

                    return (
                      <div key={chapter.id}
                        className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 overflow-hidden">
                        {/* Chapter header */}
                        <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/10 bg-surface-container">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 bg-primary/10 rounded-xl flex items-center justify-center flex-shrink-0">
                              <span className="text-sm font-extrabold text-primary">{ci + 1}</span>
                            </div>
                            <div>
                              <p className="font-bold text-on-surface">{chapter.title}</p>
                              <p className="text-xs text-on-surface-variant">
                                {completedLessons}/{totalLessons} bài đã hoàn thành
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            {/* Progress bar */}
                            <div className="hidden sm:flex flex-col items-end gap-1">
                              <div className="flex items-center gap-2">
                                <div className="w-24 h-1.5 bg-outline-variant/30 rounded-full overflow-hidden">
                                  <div className="h-full bg-primary rounded-full transition-all"
                                    style={{ width: `${progressPct}%` }} />
                                </div>
                                <span className="text-xs font-bold text-primary">{progressPct}%</span>
                              </div>
                            </div>
                            {completedLessons === totalLessons && totalLessons > 0 && (
                              <span className="flex items-center gap-1 text-xs px-2.5 py-1 bg-secondary/10 text-secondary rounded-full font-bold">
                                <span className="material-symbols-outlined" style={{ fontSize: 12 }}>check_circle</span>
                                Xong
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Lessons */}
                        <div className="divide-y divide-outline-variant/10">
                          {chapter.lessons.map((lesson, li) => (
                            <div key={lesson.id}
                              className={`flex items-center gap-4 px-5 py-3.5 hover:bg-surface-container transition-colors group
                                ${lesson.isCompleted ? "bg-green-50/40" : ""}`}>
                              {/* Toggle button */}
                              <button
                                onClick={() => toggleLesson(lesson.id, lesson.isCompleted)}
                                disabled={!cls?.isActive || toggling === lesson.id}
                                className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-all
                                  ${lesson.isCompleted
                                    ? "bg-secondary text-white shadow-sm"
                                    : "border-2 border-outline-variant/40 text-on-surface-variant hover:border-secondary hover:text-secondary"
                                  } ${toggling === lesson.id ? "opacity-50" : ""}`}
                                title={lesson.isCompleted ? "Bỏ đánh dấu hoàn thành" : "Đánh dấu hoàn thành"}
                              >
                                {toggling === lesson.id ? (
                                  <span className="material-symbols-outlined" style={{ fontSize: 16, animation: "spin 1s linear infinite" }}>sync</span>
                                ) : lesson.isCompleted ? (
                                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>check</span>
                                ) : (
                                  <span className="text-sm font-bold">{li + 1}</span>
                                )}
                              </button>

                              {/* Lesson info */}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className={`text-sm font-semibold ${lesson.isCompleted ? "line-through opacity-60" : "text-on-surface"}`}>
                                    {lesson.title}
                                  </p>
                                  {lesson.titleChinese && (
                                    <span className="chinese-text text-xs text-primary font-medium">{lesson.titleChinese}</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 mt-0.5">
                                  <span className="text-xs text-on-surface-variant flex items-center gap-1">
                                    <span className="material-symbols-outlined" style={{ fontSize: 12 }}>schedule</span>
                                    {lesson.durationMins} phút
                                  </span>
                                  {lesson.completedAt && (
                                    <span className="text-xs text-secondary flex items-center gap-1">
                                      <span className="material-symbols-outlined" style={{ fontSize: 12 }}>event_available</span>
                                      {new Date(lesson.completedAt).toLocaleDateString("vi-VN", { day: "2-digit", month: "short", year: "numeric" })}
                                    </span>
                                  )}
                                  {lesson.note && (
                                    <span className="text-xs text-on-surface-variant italic truncate max-w-xs">{lesson.note}</span>
                                  )}
                                </div>
                              </div>

                              {/* Status badge */}
                              <div className="flex-shrink-0">
                                {lesson.isCompleted ? (
                                  <span className="flex items-center gap-1.5 text-xs px-2.5 py-1 bg-secondary/10 text-secondary rounded-full font-bold">
                                    <span className="material-symbols-outlined" style={{ fontSize: 12 }}>check_circle</span>
                                    Đã dạy
                                  </span>
                                ) : (
                                  <span className="text-xs px-2.5 py-1 bg-surface-container text-on-surface-variant rounded-full font-medium">
                                    Chưa dạy
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── Tab: Kiến thức bổ sung ── */}
          {tab === "supplementary" && (
            <div className="space-y-5">
              <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="font-bold text-on-surface flex items-center gap-2">
                      <span className="material-symbols-outlined text-primary" style={{ fontSize: 20 }}>library_add</span>
                      Thêm khoá học bổ sung
                    </h3>
                    <p className="text-xs text-on-surface-variant mt-1">
                      Bài được đánh dấu đã dạy sẽ mở cho học sinh cùng từ vựng và quiz liên quan.
                    </p>
                  </div>
                  <div className="flex gap-2 min-w-0 sm:min-w-[360px]">
                    <select
                      value={supplementaryCourseId}
                      onChange={(event) => setSupplementaryCourseId(event.target.value)}
                      disabled={!cls?.isActive || savingSupplementary}
                      className="min-w-0 flex-1 border border-outline-variant/30 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-primary disabled:opacity-50"
                    >
                      <option value="">Chọn khoá học...</option>
                      {courseOptions
                        .filter(course => course.id !== cls?.course?.id && !supplementaryCourses.some(item => item.id === course.id))
                        .map(course => (
                          <option key={course.id} value={course.id}>[{course.hskLevel}] {course.title}</option>
                        ))}
                    </select>
                    <button
                      onClick={addSupplementaryCourse}
                      disabled={!cls?.isActive || !supplementaryCourseId || savingSupplementary}
                      className="px-4 py-2.5 bg-primary text-on-primary rounded-xl text-sm font-bold disabled:opacity-50"
                    >
                      {savingSupplementary ? "Đang thêm..." : "Import"}
                    </button>
                  </div>
                </div>
              </div>

              {supplementaryLoading && supplementaryCourses.length === 0 ? (
                <div className="space-y-3">{[1, 2].map(i => <Skeleton key={i} className="h-24 w-full" />)}</div>
              ) : supplementaryCourses.length === 0 ? (
                <div className="bg-surface-container-lowest rounded-2xl border border-dashed border-outline-variant/40 p-10 text-center">
                  <span className="material-symbols-outlined text-5xl text-on-surface-variant/30">auto_stories</span>
                  <p className="font-bold text-on-surface mt-3">Chưa có kiến thức bổ sung</p>
                  <p className="text-sm text-on-surface-variant mt-1">Chọn một khoá học ở phía trên để thêm vào lớp.</p>
                </div>
              ) : (
                <div className="grid gap-3">
                  {supplementaryCourses.map(course => (
                    <div key={course.id} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-5 flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                        <span className="material-symbols-outlined">menu_book</span>
                      </div>
                      <button className="flex-1 min-w-0 text-left" onClick={() => void openSupplementaryCourse(course.id)}>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-on-surface truncate">{course.title}</p>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-tertiary/10 text-tertiary">{course.hskLevel}</span>
                          {!course.isPublished && <span className="text-[10px] font-bold text-error">Bản nháp</span>}
                        </div>
                        <p className="text-xs text-on-surface-variant mt-1">{course.totalChapters} chương · {course.totalLessons} bài học · Xem tiến độ →</p>
                      </button>
                      <button
                        onClick={() => void removeSupplementaryCourse(course)}
                        disabled={!cls?.isActive}
                        className="w-9 h-9 rounded-xl text-error hover:bg-error/10 disabled:opacity-40"
                        title="Gỡ khỏi lớp"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 19 }}>delete</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {selectedSupplementaryId && (
                <div className="space-y-4 pt-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-on-surface">
                      Tiến độ: {supplementaryCourses.find(course => course.id === selectedSupplementaryId)?.title}
                    </h3>
                    <button onClick={() => setSelectedSupplementaryId(null)} className="text-xs font-bold text-on-surface-variant hover:text-primary">Đóng</button>
                  </div>
                  {supplementaryLoading ? <Skeleton className="h-28 w-full" /> : supplementaryTimeline.length === 0 ? (
                    <p className="text-sm text-on-surface-variant bg-surface-container-lowest rounded-xl p-5 border border-outline-variant/20">Khoá học chưa có bài học.</p>
                  ) : supplementaryTimeline.map((chapter, chapterIndex) => {
                    const completed = chapter.lessons.filter(lesson => lesson.isCompleted).length;
                    return (
                      <div key={chapter.id} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 overflow-hidden">
                        <div className="px-5 py-4 bg-surface-container flex items-center justify-between">
                          <p className="font-bold text-on-surface">{chapterIndex + 1}. {chapter.title}</p>
                          <span className="text-xs font-bold text-primary">{completed}/{chapter.lessons.length} bài đã dạy</span>
                        </div>
                        <div className="divide-y divide-outline-variant/10">
                          {chapter.lessons.map((lesson, lessonIndex) => (
                            <div key={lesson.id} className={`flex items-center gap-4 px-5 py-3.5 ${lesson.isCompleted ? "bg-green-50/40" : ""}`}>
                              <button
                                onClick={() => void toggleLesson(lesson.id, lesson.isCompleted)}
                                disabled={!cls?.isActive || toggling === lesson.id}
                                className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${lesson.isCompleted ? "bg-secondary text-white" : "border-2 border-outline-variant/40 text-on-surface-variant"}`}
                              >
                                <span className={lesson.isCompleted ? "material-symbols-outlined" : "text-sm font-bold"} style={{ fontSize: 16 }}>
                                  {toggling === lesson.id ? "sync" : lesson.isCompleted ? "check" : lessonIndex + 1}
                                </span>
                              </button>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-on-surface truncate">{lesson.title}</p>
                                <p className="text-xs text-on-surface-variant mt-0.5">{lesson.durationMins} phút</p>
                              </div>
                              <span className={`text-xs px-2.5 py-1 rounded-full font-bold ${lesson.isCompleted ? "bg-secondary/10 text-secondary" : "bg-surface-container text-on-surface-variant"}`}>
                                {lesson.isCompleted ? "Đã mở" : "Chưa mở"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right sidebar */}
        <div className="space-y-4">
          {/* Students quick list */}
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 18, fontVariationSettings: "'FILL' 1" }}>group</span>
                Học sinh ({cls?.stats.totalStudents ?? 0})
              </h3>
            </div>

            <div className="flex items-center gap-2 border border-outline-variant/20 rounded-xl px-3 py-2 mb-3 focus-within:border-primary transition-colors">
              <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 16 }}>search</span>
              <input placeholder="Tìm bằng email hoặc tên..."
                value={memberSearch} onChange={e => setMemberSearch(e.target.value)}
                className="flex-1 text-xs outline-none bg-transparent text-on-surface" />
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {loading ? [1,2,3].map(i => <Skeleton key={i} className="h-12 w-full" />) :
                filteredMembers.slice(0, 8).map(m => (
                  <div key={m.id} className="flex items-center gap-3 py-1.5">
                    <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0 text-on-primary text-xs font-bold overflow-hidden">
                      {m.image
                        ? <img src={m.image} alt="" className="w-full h-full object-cover" />
                        : m.name.split(" ").pop()?.[0]?.toUpperCase() ?? "?"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-on-surface truncate">{m.name}</p>
                      <p className="text-[10px] text-on-surface-variant truncate">{m.email}</p>
                    </div>
                  </div>
                ))
              }
              {!loading && cls && cls.members.length > 8 && (
                <button onClick={() => setTab("students")}
                  className="w-full text-xs text-primary font-bold py-1.5 hover:underline">
                  Xem tất cả {cls.members.length} học sinh →
                </button>
              )}
            </div>

            <button onClick={() => setModal("member")} disabled={!cls?.isActive}
              className="mt-3 w-full flex items-center justify-center gap-2 bg-secondary text-white py-2.5 rounded-xl text-sm font-bold hover:brightness-110 transition-all">
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>person_add</span>
              Thêm học sinh
            </button>
          </div>

          {/* Stats */}
          {cls && (
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Tỷ lệ chuyên cần", value: "94.2%", color: "bg-primary text-on-primary",    icon: "check_circle" },
                { label: "Bài tập đã nộp",    value: "128",   color: "bg-surface-container-lowest border border-outline-variant/20", icon: "assignment" },
                { label: "Điểm trung bình",   value: "8.4",   color: "bg-tertiary/80 text-white",     icon: "bar_chart"    },
                { label: "Số buổi còn lại",   value: `${cls.stats.doneSessions}/${cls.stats.totalSessions || 24}`, color: "bg-secondary/80 text-white", icon: "timer" },
              ].map(s => (
                <div key={s.label} className={`rounded-2xl p-4 ${s.color}`}>
                  <p className="text-[10px] font-bold uppercase tracking-wider opacity-70 mb-1">{s.label}</p>
                  <p className="text-2xl font-extrabold">{s.value}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
