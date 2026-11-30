"use client";

import { signIn } from "next-auth/react";
import Link from "next/link";
import { FormEvent, useState } from "react";

const FILL = { fontVariationSettings: "'FILL' 1" };

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    const requestedUrl = new URLSearchParams(window.location.search).get("callbackUrl");
    const callbackUrl = requestedUrl?.startsWith("/") && !requestedUrl.startsWith("//") && !requestedUrl.includes("\\")
      ? requestedUrl
      : "/";

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
      callbackUrl,
    });

    setLoading(false);

    if (result?.error) {
      setError("Email hoặc mật khẩu không đúng, hoặc tài khoản đã bị khoá.");
      return;
    }

    window.location.href = result?.url ?? callbackUrl;
  };

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-block">
            <span className="text-3xl font-extrabold tracking-tight text-primary">
              Lingua<span className="text-secondary">Craft</span>
            </span>
          </Link>
          <p className="mt-2 text-sm text-on-surface-variant">
            Không gian học tập và giảng dạy đa ngôn ngữ
          </p>
        </div>

        <div className="bg-surface-container-lowest rounded-2xl shadow-lg border border-outline-variant/20 p-8">
          <h1 className="text-2xl font-extrabold text-on-surface mb-1">
            Đăng nhập
          </h1>
          <p className="text-sm text-on-surface-variant mb-8">
            Tiếp tục học tập hoặc quản lý centre của bạn.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <p className="rounded-xl bg-error/10 px-4 py-3 text-sm font-semibold text-error">
                {error}
              </p>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-on-surface-variant">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                className="w-full rounded-xl border border-outline-variant/30 px-4 py-3 text-sm outline-none transition-colors focus:border-primary"
                placeholder="email@example.com"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-on-surface-variant">
                Mật khẩu
              </label>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                className="w-full rounded-xl border border-outline-variant/30 px-4 py-3 text-sm outline-none transition-colors focus:border-primary"
                placeholder="Nhập mật khẩu"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 bg-primary text-on-primary py-3.5 rounded-xl font-bold shadow-md hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 100 16v-4l-3 3 3 3v-4a8 8 0 01-8-8z" />
                  </svg>
                  Đang đăng nhập...
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-lg" style={FILL}>
                    login
                  </span>
                  Đăng nhập
                </>
              )}
            </button>
          </form>
        </div>

        <div className="mt-6 p-4 bg-primary-fixed/50 rounded-xl border border-primary/10">
          <div className="flex gap-3">
            <span className="material-symbols-outlined text-primary text-lg flex-shrink-0 mt-0.5">
              info
            </span>
            <div className="text-xs text-on-surface-variant leading-relaxed">
              <p className="font-semibold text-on-surface mb-1">Lưu ý cho học viên</p>
              <p>
                Tài khoản được cấp bởi giáo viên. Nếu chưa nhận được thông tin đăng nhập,
                liên hệ giáo viên của bạn.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 text-center">
          <Link href="/" className="text-xs text-on-surface-variant hover:text-primary transition-colors">
            {"<-"} Về trang chủ
          </Link>
        </div>
      </div>
    </div>
  );
}
