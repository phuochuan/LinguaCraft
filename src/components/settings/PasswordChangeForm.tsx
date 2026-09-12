"use client";

import { useState } from "react";

type PasswordFieldProps = {
  id: string;
  label: string;
  value: string;
  autoComplete: "current-password" | "new-password";
  onChange: (value: string) => void;
};

function PasswordField({ id, label, value, autoComplete, onChange }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-on-surface">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
          className="w-full rounded-xl border border-transparent bg-surface-container px-4 py-2.5 pr-11 text-sm text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/60 focus:border-primary"
          required
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-high"
        >
          <span className="material-symbols-outlined text-lg">{visible ? "visibility_off" : "visibility"}</span>
        </button>
      </div>
    </div>
  );
}

export function PasswordChangeForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (newPassword.length < 8) {
      setError("Mật khẩu mới cần có ít nhất 8 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận chưa khớp.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/profile/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Chưa thể đổi mật khẩu lúc này.");

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess("Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Chưa thể đổi mật khẩu lúc này.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-5 rounded-2xl bg-surface-container-low p-5">
      <div className="flex items-start gap-3">
        <span className="material-symbols-outlined rounded-xl bg-primary/10 p-2 text-primary">password</span>
        <div>
          <h2 className="text-sm font-bold text-on-surface">Đổi mật khẩu</h2>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Sau khi đổi, tài khoản sẽ được đăng xuất khỏi các thiết bị khác.
          </p>
        </div>
      </div>

      <PasswordField id="current-password" label="Mật khẩu hiện tại" value={currentPassword} autoComplete="current-password" onChange={setCurrentPassword} />
      <PasswordField id="new-password" label="Mật khẩu mới" value={newPassword} autoComplete="new-password" onChange={setNewPassword} />
      <PasswordField id="confirm-password" label="Nhập lại mật khẩu mới" value={confirmPassword} autoComplete="new-password" onChange={setConfirmPassword} />
      <p className="text-xs text-on-surface-variant">Dùng ít nhất 8 ký tự và không trùng mật khẩu hiện tại.</p>

      {error && <p role="alert" className="rounded-xl bg-error-container px-4 py-3 text-sm text-on-error-container">{error}</p>}
      {success && <p role="status" className="rounded-xl bg-tertiary-container px-4 py-3 text-sm text-on-tertiary-container">{success}</p>}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || !currentPassword || !newPassword || !confirmPassword}
          className="flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 font-bold text-on-primary transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving && <span className="material-symbols-outlined animate-spin text-base">progress_activity</span>}
          {saving ? "Đang đổi…" : "Đổi mật khẩu"}
        </button>
      </div>
    </form>
  );
}
