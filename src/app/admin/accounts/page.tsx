"use client";

import { useEffect, useMemo, useState } from "react";

type Role = "teacher" | "student";

type AccountItem = {
  id: string;
  name: string;
  email: string;
  role: Role;
  image: string | null;
  createdAt: string;
  updatedAt: string;
  classCount: number;
  enabled: boolean;
  passwordSet: boolean;
  passwordMustChange: boolean;
};

type Stats = {
  totalUsers: number;
  totalStudents: number;
  totalTeachers: number;
  disabledCount: number;
  missingPasswordCount: number;
};

type FlashMessage =
  | { type: "success"; text: string; password?: string; temporary?: boolean }
  | { type: "error"; text: string }
  | null;

function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse bg-surface-container rounded-xl ${className}`} />;
}

function roleLabel(role: Role) {
  return role === "teacher" ? "Giáo viên" : "Học viên";
}

function statusLabel(account: AccountItem) {
  if (account.enabled === false) return "Đã disable";
  if (!account.passwordSet) return "Chưa có mật khẩu";
  return "Đang hoạt động";
}

function ActionModal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-outline-variant/20 bg-surface-container-lowest shadow-2xl">
        <div className="flex items-center justify-between border-b border-outline-variant/10 px-6 py-4">
          <h2 className="font-bold text-on-surface">{title}</h2>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 20 }}>
              close
            </span>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function AccountFormModal({
  mode,
  account,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  account?: AccountItem | null;
  onClose: () => void;
  onSaved: (message: FlashMessage) => void;
}) {
  const [name, setName] = useState(account?.name ?? "");
  const [email, setEmail] = useState(account?.email ?? "");
  const [role, setRole] = useState<Role>(account?.role ?? "student");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const title = mode === "create" ? "Tạo account mới" : "Cập nhật account";

  const submit = async () => {
    if (!name.trim() || !email.trim()) {
      setError("Tên và email là bắt buộc");
      return;
    }

    setSaving(true);
    setError("");

    const url = mode === "create" ? "/api/admin/accounts" : `/api/admin/accounts/${account?.id}`;
    const method = mode === "create" ? "POST" : "PATCH";
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        role,
        ...(mode === "create" ? { password } : {}),
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      setSaving(false);
      setError(data.error ?? "Thao tác thất bại");
      return;
    }

    onSaved(
      mode === "create"
        ? {
            type: "success",
            text: "Đã tạo account trong database.",
            password: data.temporaryPassword,
            temporary: data.passwordTemporary,
          }
        : { type: "success", text: "Đã cập nhật account." }
    );
    onClose();
  };

  return (
    <ActionModal title={title} onClose={onClose}>
      <div className="space-y-4 p-6">
        {error && <p className="rounded-lg bg-error/10 px-3 py-2 text-xs text-error">{error}</p>}

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase text-on-surface-variant">Họ tên</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-outline-variant/30 px-4 py-3 text-sm outline-none transition-colors focus:border-primary"
            placeholder="VD: Nguyễn Văn A"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase text-on-surface-variant">Email đăng nhập</label>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-outline-variant/30 px-4 py-3 text-sm outline-none transition-colors focus:border-primary"
            placeholder="student@funchinese.vn"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase text-on-surface-variant">Vai trò</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className="w-full rounded-xl border border-outline-variant/30 px-4 py-3 text-sm outline-none transition-colors focus:border-primary"
          >
            <option value="student">Học viên</option>
            <option value="teacher">Giáo viên</option>
          </select>
        </div>

        {mode === "create" && (
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase text-on-surface-variant">
              Mật khẩu khởi tạo
            </label>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-outline-variant/30 px-4 py-3 text-sm outline-none transition-colors focus:border-primary"
              placeholder="Để trống để hệ thống sinh mật khẩu tạm"
            />
            <p className="mt-1.5 text-xs text-on-surface-variant">
              Nếu để trống, hệ thống tạo mật khẩu tạm để gửi cho người dùng.
            </p>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-3 border-t border-outline-variant/10 px-6 py-4">
        <button
          onClick={onClose}
          className="rounded-xl border border-outline-variant/40 px-5 py-2.5 text-sm font-bold text-on-surface transition-all hover:bg-surface-container"
        >
          Huỷ
        </button>
        <button
          onClick={submit}
          disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary transition-all hover:brightness-110 disabled:opacity-50"
        >
          {saving && <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
          {mode === "create" ? "Tạo account" : "Lưu thay đổi"}
        </button>
      </div>
    </ActionModal>
  );
}

export default function AdminAccountsPage() {
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"" | Role>("");
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<AccountItem | null>(null);
  const [flash, setFlash] = useState<FlashMessage>(null);

  const fetchAccounts = async (q = search, role = roleFilter) => {
    setLoading(true);
    const query = new URLSearchParams();
    if (q.trim()) query.set("q", q.trim());
    if (role) query.set("role", role);

    const response = await fetch(`/api/admin/accounts?${query.toString()}`);
    const data = await response.json();
    if (response.ok) {
      setAccounts(data.accounts ?? []);
      setStats(data.stats ?? null);
    } else {
      setFlash({ type: "error", text: data.error ?? "Không tải được danh sách account" });
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchAccounts("", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAccounts(search, roleFilter);
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, roleFilter]);

  const statCards = useMemo(
    () => [
      { label: "Tổng account", value: stats?.totalUsers ?? "—", icon: "group", tone: "bg-primary/10 text-primary" },
      { label: "Học viên", value: stats?.totalStudents ?? "—", icon: "school", tone: "bg-secondary/10 text-secondary" },
      { label: "Giáo viên", value: stats?.totalTeachers ?? "—", icon: "badge", tone: "bg-tertiary/10 text-tertiary" },
      { label: "Đang disable", value: stats?.disabledCount ?? "—", icon: "block", tone: "bg-error/10 text-error" },
    ],
    [stats]
  );

  const refreshAfterSave = async (message: FlashMessage) => {
    setFlash(message);
    await fetchAccounts(search, roleFilter);
  };

  const toggleEnabled = async (account: AccountItem) => {
    setBusyId(account.id);
    const response = await fetch(`/api/admin/accounts/${account.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !(account.enabled ?? true) }),
    });
    const data = await response.json();
    setBusyId(null);

    if (!response.ok) {
      setFlash({ type: "error", text: data.error ?? "Không đổi được trạng thái account" });
      return;
    }

    setFlash({
      type: "success",
      text: account.enabled === false ? "Đã enable account." : "Đã disable account.",
    });
    await fetchAccounts(search, roleFilter);
  };

  const resetPassword = async (account: AccountItem) => {
    setBusyId(account.id);
    const response = await fetch(`/api/admin/accounts/${account.id}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ temporary: true }),
    });
    const data = await response.json();
    setBusyId(null);

    if (!response.ok) {
      setFlash({ type: "error", text: data.error ?? "Không reset được mật khẩu" });
      return;
    }

    setFlash({
      type: "success",
      text: "Đã reset mật khẩu.",
      password: data.temporaryPassword,
      temporary: data.passwordTemporary,
    });
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      {showCreate && (
        <AccountFormModal
          mode="create"
          onClose={() => setShowCreate(false)}
          onSaved={refreshAfterSave}
        />
      )}

      {editing && (
        <AccountFormModal
          mode="edit"
          account={editing}
          onClose={() => setEditing(null)}
          onSaved={refreshAfterSave}
        />
      )}

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-on-surface">Quản lý account</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            Tạo học viên hoặc giáo viên và quản lý đăng nhập trực tiếp trong database.
          </p>
        </div>

        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary shadow-md transition-all hover:brightness-110"
        >
          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>person_add</span>
          Tạo account
        </button>
      </div>

      {flash && (
        <div
          className={`rounded-2xl border px-4 py-3 ${
            flash.type === "success"
              ? "border-secondary/20 bg-secondary/10"
              : "border-error/20 bg-error/10"
          }`}
        >
          <p className={`text-sm font-semibold ${flash.type === "success" ? "text-on-surface" : "text-error"}`}>
            {flash.text}
          </p>
          {"password" in flash && flash.password && (
            <p className="mt-1 text-sm text-on-surface-variant">
              {flash.temporary ? "Mật khẩu tạm" : "Mật khẩu khởi tạo"}:{" "}
              <span className="font-bold text-on-surface">{flash.password}</span>
              {flash.temporary ? " · gửi mật khẩu này cho người dùng" : ""}
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.label} className="flex items-center gap-4 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5">
            <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${card.tone}`}>
              <span className="material-symbols-outlined" style={{ fontSize: 22 }}>{card.icon}</span>
            </div>
            <div>
              <p className="mb-1 text-xs text-on-surface-variant">{card.label}</p>
              {loading ? <Skeleton className="h-7 w-16" /> : <p className="text-3xl font-extrabold text-on-surface">{card.value}</p>}
            </div>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-outline-variant/20 bg-surface-container-lowest">
        <div className="flex flex-col gap-3 border-b border-outline-variant/10 px-5 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-bold text-on-surface">Danh sách account</h2>
            <p className="text-xs text-on-surface-variant">
              {stats?.missingPasswordCount ?? 0} account chưa có mật khẩu đăng nhập.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex items-center gap-2 rounded-xl border border-outline-variant/30 bg-surface-container px-3 py-2">
              <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: 18 }}>search</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên hoặc email..."
                className="w-52 bg-transparent text-sm text-on-surface outline-none"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as "" | Role)}
              className="rounded-xl border border-outline-variant/30 bg-surface-container px-4 py-2 text-sm outline-none transition-colors focus:border-primary"
            >
              <option value="">Tất cả vai trò</option>
              <option value="student">Học viên</option>
              <option value="teacher">Giáo viên</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4].map((item) => (
              <Skeleton key={item} className="h-20 w-full" />
            ))}
          </div>
        ) : accounts.length === 0 ? (
          <div className="py-16 text-center">
            <span className="material-symbols-outlined mb-3 block text-5xl text-on-surface-variant/20">group_off</span>
            <p className="text-sm text-on-surface-variant">Không có account nào phù hợp bộ lọc hiện tại.</p>
          </div>
        ) : (
          <div className="divide-y divide-outline-variant/10">
            {accounts.map((account) => (
              <div key={account.id} className="flex flex-col gap-4 px-5 py-4 xl:flex-row xl:items-center">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <p className="truncate font-bold text-on-surface">{account.name}</p>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                      {roleLabel(account.role)}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        !account.passwordSet
                          ? "bg-amber-100 text-amber-800"
                          : account.enabled === false
                            ? "bg-error/10 text-error"
                            : "bg-secondary/10 text-secondary"
                      }`}
                    >
                      {statusLabel(account)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-on-surface-variant">
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>mail</span>
                      {account.email}
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>school</span>
                      {account.classCount} lớp
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>fingerprint</span>
                      {account.passwordSet ? "Đã có mật khẩu" : "Chưa có mật khẩu"}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setEditing(account)}
                    className="rounded-xl border border-outline-variant/30 px-4 py-2 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container"
                  >
                    Sửa
                  </button>
                  <button
                    onClick={() => resetPassword(account)}
                    disabled={busyId === account.id}
                    className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-bold text-primary transition-colors hover:bg-primary/15 disabled:opacity-50"
                  >
                    {busyId === account.id ? "Đang xử lý..." : "Reset password"}
                  </button>
                  <button
                    onClick={() => toggleEnabled(account)}
                    disabled={busyId === account.id}
                    className={`rounded-xl px-4 py-2 text-sm font-bold transition-all disabled:opacity-50 ${
                      account.enabled === false
                        ? "bg-secondary text-white hover:brightness-110"
                        : "bg-error text-white hover:brightness-110"
                    }`}
                  >
                    {busyId === account.id ? "Đang xử lý..." : account.enabled === false ? "Enable" : "Disable"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
