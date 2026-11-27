"use client";

import Image from "next/image";
import { CornerDownLeft, EyeOff, Grip, Minus, RotateCcw, Send, Trash2, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiPath, appPath } from "@/lib/app-url";
import { DEFAULT_CHATBOT_IMAGE, type ChatbotConfig } from "@/lib/chatbot-config";

type Source = { title: string; source: string; chunkId: string; section: string };
type Message = { id: string; role: "user" | "assistant"; content: string; sources?: Source[] };
type NotificationItem = {
  id: string;
  title: string;
  body: string;
  link: string | null;
  createdAt: string;
};

const welcomeMessage: Message = {
  id: "welcome",
  role: "assistant",
  content: "Xin chào! Mình là FunChinese AI. Bạn muốn tìm hiểu điều gì về FunChinese?",
};

function newConversationId() {
  return crypto.randomUUID().replace(/-/g, "");
}

export default function AIChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([welcomeMessage]);
  const [conversationId, setConversationId] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [retryMessage, setRetryMessage] = useState("");
  const [hidden, setHidden] = useState(false);
  const [config, setConfig] = useState<ChatbotConfig | null>(null);
  const [greetingVisible, setGreetingVisible] = useState(true);
  const [audioError, setAudioError] = useState("");
  const greetingAudioRef = useRef<HTMLAudioElement | null>(null);
  const [notification, setNotification] = useState<NotificationItem | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originLeft: number;
    originTop: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => { setConversationId(newConversationId()); }, []);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch(apiPath("/api/ai/settings"), { cache: "no-store" });
        if (!response.ok) return;
        const data: ChatbotConfig = await response.json();
        if (!cancelled) {
          setConfig(data); setGreetingVisible(true);
          setMessages((current) => current.map((message) => message.id === "welcome" ? { ...message, content: data.slogan } : message));
        }
      } catch { /* Keep the default mascot available if settings cannot load. */ }
    };
    void load();
    window.addEventListener("funchinese:chatbot-settings-changed", load);
    return () => { cancelled = true; window.removeEventListener("funchinese:chatbot-settings-changed", load); };
  }, []);
  useEffect(() => {
    if (!config?.audioUrl || hidden || !greetingVisible) return;
    const audio = new Audio(config.audioUrl);
    greetingAudioRef.current = audio;
    audio.playbackRate = 1.3;
    let disposed = false;
    let started = false;
    let attempting = false;
    const play = async () => {
      if (disposed || started || attempting) return;
      attempting = true;
      try {
        await audio.play();
        if (disposed) audio.pause();
        else { started = true; setAudioError(""); }
      } catch (err) {
        if (!disposed && err instanceof DOMException && err.name !== "NotAllowedError" && err.name !== "AbortError") {
          setAudioError("Không phát được câu chào. Bấm nghe lại để thử.");
        }
      } finally { attempting = false; }
    };
    void play();
    // Autoplay can be blocked until a trusted pointer/keyboard interaction.
    const retry = () => { void play(); };
    window.addEventListener("pointerdown", retry);
    window.addEventListener("keydown", retry);
    return () => {
      disposed = true; audio.pause();
      if (greetingAudioRef.current === audio) greetingAudioRef.current = null;
      window.removeEventListener("pointerdown", retry);
      window.removeEventListener("keydown", retry);
    };
  }, [config, hidden, greetingVisible]);
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/student/notifications", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        if (!cancelled && payload?.notifications?.[0]) setNotification(payload.notifications[0]);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending, error]);
  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 180);
  }, [open]);

  const submit = async (rawMessage: string, appendUser = true) => {
    const message = rawMessage.trim();
    if (!message || sending || !conversationId) return;
    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content: message };
    const historyBase = appendUser ? messages : messages.slice(0, -1);
    if (appendUser) setMessages((current) => [...current, userMessage]);
    setInput("");
    setError("");
    setRetryMessage(message);
    setSending(true);
    try {
      const history = historyBase.filter((item) => item.id !== "welcome").slice(-8).map(({ role, content }) => ({ role, content }));
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, conversationId, history }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Không thể gửi tin nhắn");
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: "assistant",
        content: payload.answer,
        sources: Array.isArray(payload.sources) ? payload.sources : [],
      }]);
      setRetryMessage("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Không thể gửi tin nhắn");
    } finally {
      setSending(false);
    }
  };

  const clearConversation = () => {
    setMessages([{ ...welcomeMessage, content: config?.slogan || welcomeMessage.content }]);
    setConversationId(newConversationId());
    setInput("");
    setError("");
    setRetryMessage("");
  };

  const markNotificationRead = async () => {
    if (!notification) return;
    const current = notification;
    setNotification(null);
    await fetch(`/api/student/notifications/${current.id}/read`, { method: "PATCH" }).catch(() => undefined);
    window.dispatchEvent(new Event("funchinese:notifications-changed"));
    if (current.link?.startsWith("/")) window.location.href = current.link;
  };

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !launcherRef.current) return;
    const rect = launcherRef.current.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originLeft: rect.left,
      originTop: rect.top,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 6) drag.moved = true;
    if (!drag.moved) return;
    setPosition({
      left: Math.min(Math.max(8, drag.originLeft + deltaX), window.innerWidth - 72),
      top: Math.min(Math.max(8, drag.originTop + deltaY), window.innerHeight - 72),
    });
  }

  function finishDrag(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    window.setTimeout(() => { dragRef.current = null; }, 0);
  }

  if (hidden) return null;

  const bubbleOnRight = position ? position.left < 320 : false;
  const mascotUrl = config?.imageUrl || appPath(DEFAULT_CHATBOT_IMAGE);

  return (
    <div
      ref={launcherRef}
      className="fixed bottom-20 right-3 z-[90] touch-none select-none sm:bottom-6 sm:right-6"
      style={position ? { left: position.left, top: position.top, right: "auto", bottom: "auto" } : undefined}
    >
      <section
        aria-label="FunChinese AI - Trợ lý thông tin"
        className={`fixed bottom-24 left-3 right-3 flex h-[min(72vh,620px)] origin-bottom-right flex-col overflow-hidden rounded-3xl border border-outline-variant/20 bg-surface-container-lowest shadow-2xl transition duration-200 sm:bottom-24 sm:left-auto sm:right-6 sm:w-[390px] ${open ? "pointer-events-auto translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-3 scale-95 opacity-0"}`}
      >
        <header className="flex items-center gap-3 border-b border-outline-variant/20 bg-primary px-4 py-3 text-on-primary">
          <div className="rounded-full bg-white/95 p-1">
            <Image src={mascotUrl} unoptimized alt="Linh vật FunChinese AI" width={42} height={42} className="h-10 w-10 object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-extrabold">FunChinese AI</h2>
            <p className="text-xs text-on-primary/75">Trợ lý thông tin</p>
          </div>
          <button onClick={clearConversation} disabled={sending} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" className="rounded-full p-2 hover:bg-white/15 disabled:opacity-40">
            <Trash2 className="h-4 w-4" />
          </button>
          <button onClick={() => setOpen(false)} aria-label="Thu nhỏ FunChinese AI" className="rounded-full p-2 hover:bg-white/15">
            <Minus className="h-5 w-5" />
          </button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto bg-surface-container-low p-4" aria-live="polite">
          {messages.map((message) => (
            <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[86%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${message.role === "user" ? "rounded-br-md bg-primary text-on-primary" : "rounded-bl-md bg-surface-container-lowest text-on-surface shadow-sm"}`}>
                <p className="whitespace-pre-wrap">{message.content}</p>
                {message.sources && message.sources.length > 0 && (
                  <div className="mt-3 border-t border-outline-variant/20 pt-2">
                    <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">Nguồn tham khảo</p>
                    {[...new Map(message.sources.map((source) => [source.chunkId, source])).values()].map((source) => (
                      <div key={source.chunkId} className="mt-1 rounded-lg bg-surface-container px-2 py-1.5 text-xs text-on-surface-variant" title={source.source}>
                        <span className="font-semibold text-on-surface">{source.title}</span> · {source.section}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="flex gap-1 rounded-2xl rounded-bl-md bg-surface-container-lowest px-4 py-3 shadow-sm">
                {[0, 1, 2].map((dot) => <span key={dot} className="h-2 w-2 animate-bounce rounded-full bg-primary/60" style={{ animationDelay: `${dot * 120}ms` }} />)}
              </div>
            </div>
          )}
          {error && (
            <div className="rounded-2xl border border-error/25 bg-error/10 p-3 text-sm text-error">
              <div className="flex items-start justify-between gap-2">
                <p>{error}</p>
                <button onClick={() => void submit(retryMessage, false)} disabled={sending} className="inline-flex shrink-0 items-center gap-1 font-bold hover:underline">
                  <RotateCcw className="h-3.5 w-3.5" /> Thử lại
                </button>
              </div>
            </div>
          )}
        </div>

        <form onSubmit={(event) => { event.preventDefault(); void submit(input); }} className="border-t border-outline-variant/20 bg-surface-container-lowest p-3">
          <div className="flex items-end gap-2 rounded-2xl border border-outline-variant/30 bg-surface px-3 py-2 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/10">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value.slice(0, 2_000))}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void submit(input);
                }
              }}
              rows={1}
              placeholder="Hỏi FunChinese AI..."
              aria-label="Tin nhắn cho FunChinese AI"
              className="max-h-28 min-h-7 flex-1 resize-none bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant/60"
            />
            <button type="submit" disabled={!input.trim() || sending} aria-label="Gửi tin nhắn" className="rounded-xl bg-primary p-2 text-on-primary transition hover:brightness-110 disabled:opacity-40">
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 flex items-center justify-center gap-1 text-[10px] text-on-surface-variant"><CornerDownLeft className="h-3 w-3" /> Enter để gửi · Shift+Enter xuống dòng</p>
        </form>
      </section>

      {config && greetingVisible && !open && (
        <div className={`absolute bottom-[76px] w-[min(18rem,calc(100vw-1rem))] rounded-2xl border border-amber-300/50 bg-surface-container-lowest p-4 shadow-2xl ${bubbleOnRight ? "left-0" : "right-0"}`} aria-live="polite">
          <button type="button" aria-label="Đóng câu chào" onClick={() => setGreetingVisible(false)} className="absolute right-2 top-2 rounded-full p-1 text-on-surface-variant hover:bg-surface-container"><X className="h-4 w-4" /></button>
          <p lang="zh-CN" className="whitespace-pre-wrap break-words pr-5 text-sm leading-relaxed text-on-surface">{config.slogan}</p>
          {config.audioUrl && <button type="button" onClick={() => {
            const audio = greetingAudioRef.current;
            if (!audio) return;
            audio.currentTime = 0;
            void audio.play().then(() => setAudioError("")).catch(() => setAudioError("Không phát được câu chào. Vui lòng tải lại trang."));
          }} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary"><Volume2 className="h-4 w-4" /> Nghe lại · 1.3×</button>}
          {audioError && <p role="status" className="mt-2 text-xs text-error">{audioError}</p>}
          <span className={`absolute -bottom-2 h-4 w-4 rotate-45 border-b border-r border-amber-300/50 bg-surface-container-lowest ${bubbleOnRight ? "left-6" : "right-6"}`} />
        </div>
      )}

      {notification && !open && (!config || !greetingVisible) && (
        <div className={`absolute bottom-[76px] w-[min(18rem,calc(100vw-1rem))] rounded-2xl border border-amber-300/50 bg-surface-container-lowest p-4 shadow-2xl ${bubbleOnRight ? "left-0" : "right-0"}`}>
          <button
            type="button"
            aria-label="Đóng lời nhắc thông báo"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setNotification(null)}
            className="absolute right-2 top-2 rounded-full p-1 text-on-surface-variant hover:bg-surface-container"
          >
            <X className="h-4 w-4" />
          </button>
          <p className="pr-6 text-[11px] font-extrabold uppercase tracking-wide text-amber-700">Bạn có thông báo mới</p>
          <h3 className="mt-1 text-sm font-bold text-on-surface">{notification.title}</h3>
          <p className="mt-1 line-clamp-3 text-xs leading-5 text-on-surface-variant">{notification.body}</p>
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => void markNotificationRead()}
            className="mt-3 text-xs font-extrabold text-primary hover:underline"
          >
            {notification.link?.startsWith("/") ? "Xem chi tiết" : "Đã hiểu"}
          </button>
          <span className={`absolute -bottom-2 h-4 w-4 rotate-45 border-b border-r border-amber-300/50 bg-surface-container-lowest ${bubbleOnRight ? "left-6" : "right-6"}`} />
        </div>
      )}

      <div
        className="group relative"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        <button
          onClick={() => {
            if (dragRef.current?.moved) return;
            setOpen((value) => !value);
          }}
          aria-label={open ? "Đóng FunChinese AI" : "Mở FunChinese AI"}
          aria-expanded={open}
          className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 shadow-xl ring-4 ring-white/80 transition duration-200 hover:scale-105 focus:outline-none focus-visible:ring-primary"
        >
          {open ? <X className="h-7 w-7 text-amber-950" /> : <Image src={mascotUrl} unoptimized alt="" width={60} height={60} priority={false} className="h-[58px] w-[58px] object-contain transition-transform duration-500 group-hover:rotate-3" />}
          {!open && <span className="absolute inset-0 -z-10 animate-ping rounded-full bg-amber-400/20 [animation-duration:3s]" />}
        </button>
        <span className="pointer-events-none absolute -left-1 -top-1 rounded-full bg-on-surface/75 p-1 text-inverse-on-surface opacity-0 transition-opacity group-hover:opacity-100" title="Kéo để di chuyển">
          <Grip className="h-3 w-3" />
        </span>
        <button
          type="button"
          aria-label="Ẩn linh vật trong lần truy cập này"
          title="Ẩn linh vật"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => setHidden(true)}
          className="absolute -right-2 -top-2 rounded-full bg-surface-container-lowest p-1.5 text-on-surface-variant shadow-md ring-1 ring-outline-variant/20 transition hover:text-error"
        >
          <EyeOff className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
