"use client";

import { useCallback, useEffect, useState } from "react";

type LoginSession = {
  id: string | null;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: "teacher" | "student";
  loginAt: string | null;
  lastSeenAt: string | null;
  lastHeartbeatAt: string | null;
  lastInteractionAt: string | null;
  currentPath: string | null;
  currentArea: string | null;
  expiresAt: string | null;
  logoutAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
};

type Stats = { total: number; valid: number; onlineUsers: number; activeToday: number; revoked: number };
type SessionStatus = "valid" | "logged_out" | "revoked" | "expired" | "untracked";
type PresenceStatus = "online" | "idle" | "offline" | "untracked" | "ended";
type ActivityHistory = {
  id: string;
  sessionId: string;
  path: string;
  area: string;
  startedAt: string;
  lastSeenAt: string;
  heartbeatCount: number;
  interactionCount: number;
  sessionLoginAt: string;
  userAgent: string | null;
  ipAddress: string | null;
};

type ActivityHistoryResponse = {
  user: {
    id: string;
    name: string;
    email: string;
    role: "teacher" | "student";
  };
  activities: ActivityHistory[];
  periods: Array<{
    startedAt: string;
    lastSeenAt: string;
    durationSeconds: number;
    activities: ActivityHistory[];
  }>;
};

const STATUS_META: Record<SessionStatus, { label: string; className: string }> = {
  valid: { label: "Còn hiệu lực", className: "bg-secondary/15 text-on-surface" },
  logged_out: { label: "Đã đăng xuất", className: "bg-surface-container text-on-surface-variant" },
  revoked: { label: "Đã thu hồi", className: "bg-error/10 text-error" },
  expired: { label: "Đã hết hạn", className: "bg-tertiary/10 text-on-tertiary-container" },
  untracked: { label: "Chưa có dữ liệu phiên", className: "bg-surface-container text-on-surface-variant" },
};

const PRESENCE_META: Record<PresenceStatus, { label: string; className: string; dot: string }> = {
  online: { label: "Trực tuyến", className: "bg-secondary/15 text-on-surface", dot: "bg-secondary" },
  idle: { label: "Không thao tác", className: "bg-tertiary/10 text-on-tertiary-container", dot: "bg-tertiary" },
  offline: { label: "Ngoại tuyến", className: "bg-surface-container text-on-surface-variant", dot: "bg-outline" },
  untracked: { label: "Chưa ghi nhận", className: "bg-surface-container text-on-surface-variant", dot: "bg-outline-variant" },
  ended: { label: "Phiên đã kết thúc", className: "bg-surface-container text-on-surface-variant", dot: "bg-outline-variant" },
};

const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";

function getStatus(session: LoginSession): SessionStatus {
  if (!session.id || !session.expiresAt) return "untracked";
  if (session.revokedAt) return "revoked";
  if (session.logoutAt) return "logged_out";
  if (new Date(session.expiresAt).getTime() <= Date.now()) return "expired";
  return "valid";
}

function getPresenceStatus(session: LoginSession): PresenceStatus {
  if (!session.id) return "untracked";
  if (getStatus(session) !== "valid") return "ended";
  if (!session.lastHeartbeatAt) return "untracked";

  const now = Date.now();
  const heartbeatAge = now - new Date(session.lastHeartbeatAt).getTime();
  if (heartbeatAge > 2 * 60 * 1000) return "offline";

  const interactionAge = session.lastInteractionAt
    ? now - new Date(session.lastInteractionAt).getTime()
    : Number.POSITIVE_INFINITY;
  return interactionAge <= 5 * 60 * 1000 ? "online" : "idle";
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: VIETNAM_TIME_ZONE,
  }).format(new Date(value));
}

function describeDevice(userAgent: string | null) {
  if (!userAgent) return "Không rõ thiết bị";
  const browser = userAgent.includes("Edg/") ? "Edge"
    : userAgent.includes("Chrome/") ? "Chrome"
      : userAgent.includes("Firefox/") ? "Firefox"
        : userAgent.includes("Safari/") ? "Safari"
          : "Trình duyệt khác";
  const device = /Android/i.test(userAgent) ? "Android"
    : /iPhone|iPad/i.test(userAgent) ? "iPhone/iPad"
      : /Windows/i.test(userAgent) ? "Windows"
        : /Macintosh/i.test(userAgent) ? "macOS"
          : /Linux/i.test(userAgent) ? "Linux"
            : "Thiết bị khác";
  return `${browser} · ${device}`;
}

function formatDuration(startedAt: string, lastSeenAt: string) {
  const durationMs = Math.max(0, new Date(lastSeenAt).getTime() - new Date(startedAt).getTime());
  const minutes = Math.floor(durationMs / 60_000);
  if (minutes < 1) return "Dưới 1 phút";
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} giờ ${remainingMinutes} phút` : `${hours} giờ`;
}

function formatDurationSeconds(durationSeconds: number) {
  const minutes = Math.floor(durationSeconds / 60);
  if (minutes < 1) return "Dưới 1 phút";
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} giờ ${remainingMinutes} phút` : `${hours} giờ`;
}

export default function UserSessionsPage() {
  const [sessions, setSessions] = useState<LoginSession[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [presence, setPresence] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [historyTarget, setHistoryTarget] = useState<LoginSession | null>(null);
  const [historyData, setHistoryData] = useState<ActivityHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const loadSessions = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (status) params.set("status", status);
    if (presence) params.set("presence", presence);

    try {
      const response = await fetch(`/api/admin/user-sessions?${params.toString()}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không tải được phiên đăng nhập");
      setSessions(data.sessions);
      setStats(data.stats);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không tải được phiên đăng nhập");
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [presence, search, status]);

  useEffect(() => {
    const timeout = window.setTimeout(loadSessions, 250);
    const interval = window.setInterval(() => void loadSessions(false), 30_000);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, [loadSessions]);

  useEffect(() => {
    if (!historyTarget) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHistoryTarget(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [historyTarget]);

  async function openHistory(session: LoginSession) {
    if (!session.id) return;
    setHistoryTarget(session);
    setHistoryData(null);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      const response = await fetch(`/api/admin/user-sessions/${session.id}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Không tải được lịch sử hoạt động");
      setHistoryData(data);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Không tải được lịch sử hoạt động");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function revokeSession(session: LoginSession) {
    if (!session.id) return;
    if (!window.confirm(`Thu hồi phiên đăng nhập của ${session.userName}?`)) return;
    setBusyId(session.id);
    setMessage("");
    const response = await fetch(`/api/admin/user-sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Giáo viên thu hồi từ trang quản lý phiên" }),
    });
    const data = await response.json();
    setBusyId(null);
    if (!response.ok) {
      setMessage(data.error ?? "Không thu hồi được phiên");
      return;
    }
    setMessage("Đã thu hồi phiên. Người dùng sẽ bị ngắt quyền truy cập ở request kế tiếp.");
    await loadSessions();
  }

  const cards = [
    { label: "Đang trực tuyến", value: stats?.onlineUsers ?? 0, icon: "wifi" },
    { label: "Hoạt động hôm nay", value: stats?.activeToday ?? 0, icon: "today" },
    { label: "Phiên còn hiệu lực", value: stats?.valid ?? 0, icon: "verified_user" },
    { label: "Tổng phiên đã ghi nhận", value: stats?.total ?? 0, icon: "history" },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-extrabold text-on-surface">Hoạt động người dùng</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Theo dõi ai đang truy cập, khu vực họ đang sử dụng và quản lý các phiên đăng nhập.
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm font-semibold text-on-surface">
          {message}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="flex items-center gap-4 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5">
            <span className="material-symbols-outlined text-primary">{card.icon}</span>
            <div>
              <p className="text-xs text-on-surface-variant">{card.label}</p>
              <p className="text-2xl font-extrabold text-on-surface">{loading ? "—" : card.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 sm:flex-row">
        <div className="flex flex-1 items-center gap-2 rounded-xl bg-surface-container px-3">
          <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 19 }}>search</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm tên, email hoặc IP..."
            className="w-full bg-transparent py-2.5 text-sm outline-none"
          />
        </div>
        <select
          value={presence}
          onChange={(event) => setPresence(event.target.value)}
          className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-4 py-2.5 text-sm font-semibold outline-none"
        >
          <option value="">Mọi trạng thái truy cập</option>
          <option value="online">Trực tuyến</option>
          <option value="idle">Không thao tác</option>
          <option value="offline">Ngoại tuyến</option>
        </select>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-4 py-2.5 text-sm font-semibold outline-none"
        >
          <option value="">Mọi trạng thái phiên</option>
          <option value="valid">Còn hiệu lực</option>
          <option value="logged_out">Đã đăng xuất</option>
          <option value="revoked">Đã thu hồi</option>
          <option value="expired">Đã hết hạn</option>
          <option value="untracked">Chưa có dữ liệu phiên</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-outline-variant/20 bg-surface-container-lowest">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1320px] text-left text-sm">
            <thead className="bg-surface-container text-xs uppercase text-on-surface-variant">
              <tr>
                <th className="px-4 py-3">Người dùng</th>
                <th className="px-4 py-3">Đăng nhập (UTC+7)</th>
                <th className="px-4 py-3">Truy cập hiện tại</th>
                <th className="px-4 py-3">Ghi nhận gần nhất (UTC+7)</th>
                <th className="px-4 py-3">Kết thúc / hết hạn (UTC+7)</th>
                <th className="px-4 py-3">Thiết bị</th>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3">Trạng thái phiên</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/15">
              {!loading && sessions.map((session) => {
                const sessionStatus = getStatus(session);
                const presenceStatus = getPresenceStatus(session);
                const presenceMeta = PRESENCE_META[presenceStatus];
                const endedAt = session.revokedAt ?? session.logoutAt ?? session.expiresAt;
                return (
                  <tr key={session.id ?? `untracked-${session.userId}`} className="hover:bg-surface-container-low/50">
                    <td className="px-4 py-3">
                      <p className="font-bold text-on-surface">{session.userName}</p>
                      <p className="text-xs text-on-surface-variant">{session.userEmail} · {session.userRole === "teacher" ? "Giáo viên" : "Học viên"}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-on-surface-variant">{formatDate(session.loginAt)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${presenceMeta.className}`}>
                        <span className={`h-2 w-2 rounded-full ${presenceMeta.dot}`} />
                        {presenceMeta.label}
                      </span>
                      <p className="mt-1.5 text-xs font-semibold text-on-surface">
                        {session.id ? (session.currentArea ?? "Chưa có dữ liệu") : "Chưa được hệ thống theo dõi"}
                      </p>
                      {session.currentPath && <p className="max-w-[230px] truncate text-[11px] text-on-surface-variant" title={session.currentPath}>{session.currentPath}</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-on-surface-variant">{formatDate(session.lastHeartbeatAt ?? session.lastSeenAt)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-on-surface-variant">{formatDate(endedAt)}</td>
                    <td className="px-4 py-3 text-on-surface-variant" title={session.userAgent ?? undefined}>{describeDevice(session.userAgent)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-on-surface-variant">{session.ipAddress ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_META[sessionStatus].className}`} title={session.revokeReason ?? undefined}>
                        {STATUS_META[sessionStatus].label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {session.id ? (
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void openHistory(session)}
                            className="rounded-lg px-3 py-1.5 text-xs font-bold text-primary transition-colors hover:bg-primary/10"
                          >
                            Lịch sử
                          </button>
                          {sessionStatus === "valid" && (
                            <button
                              type="button"
                              onClick={() => revokeSession(session)}
                              disabled={busyId === session.id}
                              className="rounded-lg px-3 py-1.5 text-xs font-bold text-error transition-colors hover:bg-error/10 disabled:opacity-50"
                            >
                              {busyId === session.id ? "Đang thu hồi..." : "Thu hồi"}
                            </button>
                          )}
                        </div>
                      ) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {loading && <p className="p-8 text-center text-sm text-on-surface-variant">Đang tải phiên đăng nhập...</p>}
        {!loading && sessions.length === 0 && <p className="p-8 text-center text-sm text-on-surface-variant">Chưa có phiên phù hợp.</p>}
      </div>

      {historyTarget && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="activity-history-title"
        >
          <button
            type="button"
            aria-label="Đóng lịch sử hoạt động"
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
            onClick={() => setHistoryTarget(null)}
          />
          <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-outline-variant/20 bg-surface-container-lowest shadow-2xl">
            <div className="flex items-start gap-3 border-b border-outline-variant/15 px-5 py-4 md:px-6">
              <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <span className="material-symbols-outlined">history</span>
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="activity-history-title" className="truncate text-lg font-extrabold text-on-surface">
                  Lịch sử hành vi · {historyData?.user.name ?? historyTarget.userName}
                </h2>
                <p className="mt-0.5 truncate text-xs text-on-surface-variant">
                  {historyData?.user.email ?? historyTarget.userEmail} · Tối đa 200 lượt truy cập gần nhất
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setHistoryTarget(null)}
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>close</span>
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-5 md:px-6">
              {historyLoading && (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-on-surface-variant">
                  <span className="material-symbols-outlined animate-spin">progress_activity</span>
                  Đang tải lịch sử...
                </div>
              )}
              {historyError && (
                <p className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm font-semibold text-error">
                  {historyError}
                </p>
              )}
              {!historyLoading && !historyError && historyData?.activities.length === 0 && (
                <div className="py-12 text-center">
                  <span className="material-symbols-outlined text-4xl text-on-surface-variant/30">history_toggle_off</span>
                  <p className="mt-2 text-sm font-semibold text-on-surface">Chưa có lịch sử điều hướng</p>
                  <p className="mt-1 text-xs text-on-surface-variant">Dữ liệu sẽ xuất hiện khi user truy cập hoặc chuyển trang lần tiếp theo.</p>
                </div>
              )}
              {!historyLoading && historyData && historyData.activities.length > 0 && (
                <div className="space-y-5">
                  {historyData.periods.map((period, periodIndex) => (
                    <section key={`${period.startedAt}-${periodIndex}`} className="space-y-3">
                      <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3">
                        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-sm font-extrabold text-on-surface">Khoảng sử dụng {historyData.periods.length - periodIndex}</p>
                          <span className="text-sm font-extrabold text-primary">Tổng {formatDurationSeconds(period.durationSeconds)}</span>
                        </div>
                        <p className="mt-1 text-xs text-on-surface-variant">
                          {formatDate(period.startedAt)} – {formatDate(period.lastSeenAt)} · {period.activities.length} lượt trang
                        </p>
                      </div>
                      {period.activities.slice().reverse().map((activity) => (
                    <article key={activity.id} className="rounded-2xl border border-outline-variant/20 bg-surface-container-low/50 p-4">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary">
                          <span className="material-symbols-outlined" style={{ fontSize: 19 }}>web_traffic</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0">
                              <h3 className="font-bold text-on-surface">{activity.area}</h3>
                              <p className="truncate font-mono text-[11px] text-on-surface-variant" title={activity.path}>{activity.path}</p>
                            </div>
                            <span className="whitespace-nowrap rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                              {formatDuration(activity.startedAt, activity.lastSeenAt)}
                            </span>
                          </div>
                          <div className="mt-3 grid gap-2 text-xs text-on-surface-variant sm:grid-cols-2">
                            <p><span className="font-bold text-on-surface">Bắt đầu:</span> {formatDate(activity.startedAt)}</p>
                            <p><span className="font-bold text-on-surface">Gần nhất:</span> {formatDate(activity.lastSeenAt)}</p>
                            <p><span className="font-bold text-on-surface">Tương tác:</span> {activity.interactionCount} nhịp · {activity.heartbeatCount} heartbeat</p>
                            <p title={activity.userAgent ?? undefined}><span className="font-bold text-on-surface">Thiết bị:</span> {describeDevice(activity.userAgent)}</p>
                          </div>
                          <p className="mt-2 text-[11px] text-on-surface-variant/80">
                            Phiên đăng nhập {formatDate(activity.sessionLoginAt)} · IP {activity.ipAddress ?? "—"}
                          </p>
                        </div>
                      </div>
                    </article>
                      ))}
                    </section>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-outline-variant/15 px-5 py-3 text-xs text-on-surface-variant md:px-6">
              Các lượt cách nhau không quá 10 phút được gộp thành một khoảng sử dụng. Chỉ lưu đường dẫn không có query string, thời gian và nhịp tương tác; không lưu nội dung user nhập.
            </div>
          </div>
        </div>
      )}

      <p className="text-xs text-on-surface-variant">
        Tất cả ngày giờ hiển thị theo giờ Việt Nam (UTC+7). Trực tuyến được xác định khi có heartbeat trong 2 phút và có tương tác trong 5 phút gần nhất. Lịch sử tạo một lượt mới khi user chuyển trang hoặc gián đoạn quá 10 phút, và cập nhật lượt hiện tại mỗi 60 giây. Dữ liệu tự làm mới mỗi 30 giây; phiên đăng nhập tự hết hạn sau 30 ngày.
      </p>
    </div>
  );
}
