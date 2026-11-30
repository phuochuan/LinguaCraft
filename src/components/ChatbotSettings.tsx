"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { apiPath, appPath } from "@/lib/app-url";
import { DEFAULT_CHATBOT_IMAGE, DEFAULT_CHATBOT_SLOGAN, DEFAULT_CHATBOT_PLAYBACK_RATE, type ChatbotConfig } from "@/lib/chatbot-config";
import { configureChatbotAudio } from "@/lib/chatbot-audio";
import { ChatbotSpeedSelect } from "@/components/ChatbotSpeedSelect";

export function ChatbotSettings() {
  const [config, setConfig] = useState<ChatbotConfig | null>(null);
  const [slogan, setSlogan] = useState(DEFAULT_CHATBOT_SLOGAN);
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [resetImage, setResetImage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [playbackRate, setPlaybackRate] = useState(DEFAULT_CHATBOT_PLAYBACK_RATE);
  const playbackRateRef = useRef(DEFAULT_CHATBOT_PLAYBACK_RATE);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(apiPath("/api/ai/settings"), { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (!cancelled) { setConfig(data); setSlogan(data.slogan); }
      })
      .catch(() => { if (!cancelled) setError("Không tải được cài đặt. Vui lòng tải lại trang."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; audioRef.current?.pause(); };
  }, []);

  useEffect(() => {
    if (!image) { setPreview(""); return; }
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  async function listen() {
    setBusy(true); setError(""); setNotice("");
    // Create the element during the click so browsers can grant playback permission.
    audioRef.current?.pause();
    const audio = new Audio();
    audioRef.current = audio;
    try {
      const response = await fetch(apiPath("/api/admin/questions/generate-audio"), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: slogan.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không tạo được giọng đọc");
      audio.src = data.url;
      configureChatbotAudio(audio, playbackRateRef.current);
      audio.addEventListener("loadedmetadata", () => configureChatbotAudio(audio, playbackRateRef.current), { once: true });
      await audio.play();
    } catch { setError("Không phát được giọng đọc. Vui lòng thử lại."); }
    finally { setBusy(false); }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const form = new FormData();
    form.set("slogan", slogan);
    form.set("resetImage", String(resetImage));
    if (image) form.set("image", image);
    try {
      const response = await fetch(apiPath("/api/admin/settings/chatbot"), { method: "PUT", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không thể lưu");
      setConfig(data); setSlogan(data.slogan); setImage(null); setResetImage(false);
      if (fileRef.current) fileRef.current.value = "";
      setNotice("Đã lưu ảnh và slogan chatbox.");
      window.dispatchEvent(new Event("linguacraft:chatbot-settings-changed"));
    } catch (err) { setError(err instanceof Error ? err.message : "Không thể lưu"); }
    finally { setBusy(false); }
  }

  const imageUrl = preview || (resetImage ? appPath(DEFAULT_CHATBOT_IMAGE) : config?.imageUrl) || appPath(DEFAULT_CHATBOT_IMAGE);
  return (
    <section className="rounded-2xl border border-outline-variant/10 bg-surface-container-lowest p-6 text-on-surface">
      <h2 className="font-bold">Chatbox · Ảnh và câu chào</h2>
      <p className="mt-1 text-sm text-on-surface-variant">Hiện câu chào mỗi lần người dùng truy cập. Giọng đọc hiện hỗ trợ nội dung tiếng Trung; các ngôn ngữ khác hiển thị dạng chữ.</p>
      {loading ? <p className="mt-4">Đang tải...</p> : (
        <form onSubmit={save} className="mt-5 space-y-4">
          <fieldset disabled={busy || !config} className="space-y-4 disabled:opacity-60">
            <div className="rounded-2xl border border-outline-variant/15 bg-surface-container p-4">
              <p className="text-xs font-semibold text-on-surface-variant">Xem trước trên trang học sinh</p>
              <div className="ml-auto mt-4 w-full max-w-xs rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-primary">LinguaCraft chào bạn</p>
                <p className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-base leading-7">{slogan}</p>
              </div>
              <div className="ml-auto mt-3 flex h-28 w-[88px] items-center justify-center overflow-hidden rounded-2xl border border-outline-variant/20 bg-white p-1 shadow-sm">
                <Image src={imageUrl} unoptimized width={80} height={104} alt="Ảnh chatbox xem trước" className="h-full w-full object-contain" />
              </div>
            </div>
            <label className="block text-sm font-semibold">Ảnh chatbox
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="mt-2 block w-full text-sm" onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type) || file.size > 5 * 1024 * 1024) {
                  setError("Chọn ảnh PNG, JPG, WebP hoặc GIF tối đa 5 MB"); event.target.value = ""; return;
                }
                setImage(file); setResetImage(false); setError(""); setNotice("");
              }} />
            </label>
            <p className="text-xs text-on-surface-variant">PNG, JPG, WebP hoặc GIF, tối đa 5 MB. Ảnh dọc, vuông hoặc ngang đều được giữ nguyên tỷ lệ, không cắt ảnh.</p>
            <button type="button" className="text-sm font-semibold text-primary" onClick={() => {
              setImage(null); setResetImage(true); setNotice(""); if (fileRef.current) fileRef.current.value = "";
            }}>Dùng lại biểu tượng LinguaCraft</button>
            <label className="block text-sm font-semibold">Câu chào
              <textarea required maxLength={300} rows={3} value={slogan} onChange={(event) => { setSlogan(event.target.value); setNotice(""); }} className="mt-2 block w-full rounded-xl border border-outline-variant/30 bg-surface p-3 font-normal" />
            </label>
            <p className="text-xs text-on-surface-variant">{slogan.length}/300 ký tự. Nếu trình duyệt chặn tự phát, câu chào sẽ phát sau thao tác đầu tiên.</p>
            <div className="flex flex-wrap items-center gap-3">
              <ChatbotSpeedSelect value={playbackRate} onChange={(rate) => { setPlaybackRate(rate); playbackRateRef.current = rate; if (audioRef.current) configureChatbotAudio(audioRef.current, rate); }} />
              <button type="button" disabled={!/\p{Script=Han}/u.test(slogan)} onClick={() => void listen()} className="rounded-xl border border-outline-variant/30 px-4 py-2 text-sm font-bold disabled:opacity-40">Nghe thử tiếng Trung {playbackRate}×</button>
              <button type="submit" className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary">{busy ? "Đang xử lý..." : "Lưu chatbox"}</button>
            </div>
          </fieldset>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-error">{error}</p>}
      {notice && <p role="status" className="mt-3 text-sm text-primary">{notice}</p>}
    </section>
  );
}
