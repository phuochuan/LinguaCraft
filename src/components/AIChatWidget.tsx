"use client";

import Image from "next/image";
import { CornerDownLeft, EyeOff, Grip, Minus, RotateCcw, Send, Trash2, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiPath, appPath } from "@/lib/app-url";
import { DEFAULT_CHATBOT_IMAGE, DEFAULT_CHATBOT_PLAYBACK_RATE, type ChatbotConfig } from "@/lib/chatbot-config";
import { configureChatbotAudio } from "@/lib/chatbot-audio";
import { ChatbotSpeedSelect } from "@/components/ChatbotSpeedSelect";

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
  content: "Xin chào! Mình là LinguaCraft AI. Bạn muốn tìm hiểu điều gì về LinguaCraft?",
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
  const [playbackRate, setPlaybackRate] = useState(DEFAULT_CHATBOT_PLAYBACK_RATE);
  const playbackRateRef = useRef(DEFAULT_CHATBOT_PLAYBACK_RATE);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [notification, setNotification] = useState<NotificationItem | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLDivElement>(null);
  const launcherButtonRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originLeft: number;
    originTop: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => { setConversationId(newConversationId()); }, []);
  useEffect(() => {
    const resize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      setPosition((current) => current ? {
        left: Math.min(Math.max(8, current.left), window.innerWidth - 96),
        top: Math.min(Math.max(8, current.top), window.innerHeight - 120),
      } : null);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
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
    window.addEventListener("linguacraft:chatbot-settings-changed", load);
    return () => { cancelled = true; window.removeEventListener("linguacraft:chatbot-settings-changed", load); };
  }, []);
  useEffect(() => {
    if (!config?.audioUrl || hidden || !greetingVisible) return;
    const audio = new Audio(config.audioUrl);
    greetingAudioRef.current = audio;
    const applyRate = () => configureChatbotAudio(audio, playbackRateRef.current);
    applyRate();
    audio.addEventListener("loadedmetadata", applyRate);
    let disposed = false;
    let started = false;
    let attempting = false;
    const play = async () => {
      if (disposed || started || attempting) return;
      attempting = true;
      try {
        applyRate();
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
      audio.removeEventListener("loadedmetadata", applyRate);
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
    window.dispatchEvent(new Event("linguacraft:notifications-changed"));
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
      width: rect.width,
      height: rect.height,
      moved: false,
    };
    launcherButtonRef.current?.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 6) drag.moved = true;
    if (!drag.moved) return;
    setPosition({
      left: Math.min(Math.max(8, drag.originLeft + deltaX), window.innerWidth - drag.width - 8),
      top: Math.min(Math.max(8, drag.originTop + deltaY), window.innerHeight - drag.height - 8),
    });
  }

  function finishDrag(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (launcherButtonRef.current?.hasPointerCapture(event.pointerId)) {
      launcherButtonRef.current.releasePointerCapture(event.pointerId);
    }
    window.setTimeout(() => { dragRef.current = null; }, 0);
  }

  if (hidden) return null;

  const launcherLeft = position?.left ?? viewport.width - (viewport.width >= 640 ? 24 : 12) - 88;
  const launcherTop = position?.top ?? viewport.height - (viewport.width >= 640 ? 24 : 80) - 112;
  const bubbleWidth = Math.min(320, viewport.width - 24);
  const bubbleLeft = Math.min(Math.max(12, launcherLeft + 88 - bubbleWidth), viewport.width - bubbleWidth - 12);
  const bubbleBelow = position !== null && launcherTop < (viewport.height - 112) / 2;
  const bubbleSpace = bubbleBelow ? viewport.height - launcherTop - 136 : launcherTop - 24;
  const greetingTextMaxHeight = Math.max(40, Math.min(viewport.height * 0.3, bubbleSpace - 112));
  const bubbleStyle: React.CSSProperties | undefined = viewport.width ? {
    position: "fixed", left: bubbleLeft, right: "auto", width: bubbleWidth,
    ...(bubbleBelow ? { top: launcherTop + 124, bottom: "auto" } : { bottom: viewport.height - launcherTop + 12, top: "auto" }),
  } : undefined;
  const arrowStyle: React.CSSProperties = { left: Math.min(Math.max(16, launcherLeft + 44 - bubbleLeft - 8), bubbleWidth - 32) };
  const bubbleClassName = "absolute bottom-[calc(100%+12px)] right-0 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-xl";
  const mascotUrl = config?.imageUrl || appPath(DEFAULT_CHATBOT_IMAGE);

  return (
    <div
      ref={launcherRef}
      className="fixed bottom-20 right-3 z-[90] touch-none select-none sm:bottom-6 sm:right-6"
      style={position ? { left: position.left, top: position.top, right: "auto", bottom: "auto" } : undefined}
    >
      <section
        aria-label="LinguaCraft AI - Trợ lý thông tin"
        className={`fixed bottom-[204px] left-3 right-3 flex h-[min(620px,calc(100dvh-220px))] origin-bottom-right flex-col overflow-hidden rounded-3xl border border-outline-variant/20 bg-surface-container-lowest shadow-2xl transition duration-200 sm:bottom-[148px] sm:left-auto sm:right-6 sm:h-[min(620px,calc(100dvh-164px))] sm:w-[390px] ${open ? "pointer-events-auto translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-3 scale-95 opacity-0"}`}
      >
        <header className="flex items-center gap-3 border-b border-outline-variant/20 bg-primary px-4 py-3 text-on-primary">
          <div className="flex h-14 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1">
            <Image src={mascotUrl} unoptimized alt="Linh vật LinguaCraft AI" width={48} height={56} className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-extrabold">LinguaCraft AI</h2>
            <p className="text-xs text-on-primary/75">Trợ lý thông tin</p>
          </div>
          <button onClick={clearConversation} disabled={sending} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" className="rounded-full p-2 hover:bg-white/15 disabled:opacity-40">
            <Trash2 className="h-4 w-4" />
          </button>
          <button onClick={() => setOpen(false)} aria-label="Thu nhỏ LinguaCraft AI" className="rounded-full p-2 hover:bg-white/15">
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
              placeholder="Hỏi LinguaCraft AI..."
              aria-label="Tin nhắn cho LinguaCraft AI"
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
        <div className={bubbleClassName} style={bubbleStyle} aria-label="Câu chào LinguaCraft AI" aria-live="polite">
          <button type="button" aria-label="Đóng câu chào" onClick={() => setGreetingVisible(false)} className="absolute right-2 top-2 rounded-full p-1 text-on-surface-variant hover:bg-surface-container"><X className="h-4 w-4" /></button>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-primary">LinguaCraft chào bạn</p>
          <p style={{ maxHeight: greetingTextMaxHeight }} className="overflow-y-auto whitespace-pre-wrap break-words pr-5 text-base leading-7 text-on-surface">{config.slogan}</p>
          {config.audioUrl && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/15 pt-3"><button type="button" onClick={() => {
            const audio = greetingAudioRef.current;
            if (!audio) return;
            configureChatbotAudio(audio, playbackRateRef.current);
            audio.currentTime = 0;
            void audio.play().then(() => setAudioError("")).catch(() => setAudioError("Không phát được câu chào. Vui lòng tải lại trang."));
          }} className="inline-flex items-center gap-1.5 py-1.5 text-xs font-bold text-primary"><Volume2 className="h-4 w-4" /> Nghe lại</button>
          <ChatbotSpeedSelect value={playbackRate} onChange={(rate) => {
            setPlaybackRate(rate); playbackRateRef.current = rate;
            if (greetingAudioRef.current) configureChatbotAudio(greetingAudioRef.current, rate);
          }} /></div>}
          {audioError && <p role="status" className="mt-2 text-xs text-error">{audioError}</p>}
          <span style={arrowStyle} className={`absolute h-4 w-4 rotate-45 border-outline-variant/20 bg-surface-container-lowest ${bubbleBelow ? "-top-2 border-l border-t" : "-bottom-2 border-b border-r"}`} />
        </div>
      )}

      {notification && !open && (!config || !greetingVisible) && (
        <div className={bubbleClassName} style={bubbleStyle}>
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
          <span style={arrowStyle} className={`absolute h-4 w-4 rotate-45 border-outline-variant/20 bg-surface-container-lowest ${bubbleBelow ? "-top-2 border-l border-t" : "-bottom-2 border-b border-r"}`} />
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
          ref={launcherButtonRef}
          onClick={() => {
            if (dragRef.current?.moved) return;
            setOpen((value) => !value);
          }}
          aria-label={open ? "Đóng LinguaCraft AI" : "Mở LinguaCraft AI"}
          aria-expanded={open}
          className="relative flex h-28 w-[88px] items-center justify-center overflow-hidden rounded-2xl border border-outline-variant/20 bg-white p-1 shadow-xl transition duration-200 hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {open ? <X className="h-7 w-7 text-primary" /> : <Image src={mascotUrl} unoptimized draggable={false} alt="" width={80} height={104} priority={false} className="h-full w-full object-contain" />}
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
