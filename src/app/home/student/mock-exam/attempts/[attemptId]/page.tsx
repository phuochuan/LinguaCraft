"use client";

import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

type Option = { id: string; key: string; text: string | null; imageUrl: string | null };
type Question = { id: string; number: number; questionType: string; questionText: string | null; transcript: string | null; explanation: string | null; correctAnswer: { value?: unknown } | null; imageUrls: string[]; options: Option[]; groupId: string | null; audioUrl: string | null; answer: unknown; checked: boolean; isCorrect: boolean | null };
type Section = { id: string; type: string; title: string; parts: Array<{ id: string; title: string; groups: Array<{ id: string; title: string | null; passage: string | null }>; questions: Question[] }> };
type Payload = { attempt: { id: string; examName: string; level: string; mode: string; status: string; currentQuestionId: string | null; version: number; score: number | null; correctCount: number | null; totalQuestions: number | null; sectionScores: Array<{ section: string; correct: number; total: number }> | null }; sections: Section[] };
type FlatQuestion = Question & { sectionId: string; group: { id: string; title: string | null; passage: string | null } | null };

export default function ExamAttemptPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const router = useRouter();
  const [data, setData] = useState<Payload | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<unknown>("");
  const [version, setVersion] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{ isCorrect: boolean; transcript: string | null; explanation: string | null; correctAnswer: { value?: unknown } | null } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch(`/api/student/exam-attempts/${attemptId}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Không thể tải bài làm");
    setData(payload); setVersion(payload.attempt.version);
  }, [attemptId]);
  useEffect(() => { void load().catch((reason) => setError(reason.message)); }, [load]);

  const questions = useMemo<FlatQuestion[]>(() => data?.sections.flatMap((section) => section.parts.flatMap((part) => part.questions.map((question) => ({ ...question, sectionId: section.id, group: part.groups.find((group) => group.id === question.groupId) ?? null })))) ?? [], [data]);
  useEffect(() => {
    if (!data?.attempt.currentQuestionId) return;
    const position = questions.findIndex((question) => question.id === data.attempt.currentQuestionId);
    if (position >= 0) setIndex(position);
  }, [data?.attempt.currentQuestionId, questions]);
  const current = questions[index] ?? null;
  useEffect(() => {
    setAnswer(current?.answer ?? "");
    setFeedback(current?.checked ? { isCorrect: Boolean(current.isCorrect), transcript: current.transcript, explanation: current.explanation, correctAnswer: current.correctAnswer } : null);
  }, [current]);

  function hasAnswer(value: unknown) {
    if (typeof value === "string") return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    return Boolean(value && typeof value === "object" && Object.keys(value).length > 0);
  }

  async function save(nextAnswer: unknown = answer) {
    if (!current || !hasAnswer(nextAnswer)) return false;
    setSaving(true); setError("");
    try {
      const response = await fetch(`/api/student/exam-attempts/${attemptId}/answers/${current.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: nextAnswer, currentSectionId: current.sectionId, expectedVersion: version }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Không thể lưu đáp án");
      setVersion(payload.version);
      setData((previous) => previous ? { ...previous, sections: previous.sections.map((section) => ({ ...section, parts: section.parts.map((part) => ({ ...part, questions: part.questions.map((question) => question.id === current.id ? { ...question, answer: nextAnswer, checked: false } : question) })) })) } : previous);
      return true;
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); return false; }
    finally { setSaving(false); }
  }

  async function choose(value: string) { setAnswer(value); setFeedback(null); await save(value); }
  async function check() {
    if (!current || !await save()) return;
    const response = await fetch(`/api/student/exam-attempts/${attemptId}/check`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ questionId: current.id }) });
    const payload = await response.json();
    if (!response.ok) { setError(payload.error); return; }
    setFeedback(payload);
  }
  async function submit() {
    if (hasAnswer(answer) && !await save()) return;
    const response = await fetch(`/api/student/exam-attempts/${attemptId}/submit`, { method: "POST" });
    const payload = await response.json();
    if (!response.ok) { setError(payload.error); return; }
    setData(payload); router.replace(`/home/student/mock-exam/attempts/${attemptId}`);
  }
  async function retryWrong() {
    const response = await fetch(`/api/student/exam-attempts/${attemptId}/retry-wrong`, { method: "POST" });
    const payload = await response.json();
    if (!response.ok) { setError(payload.error); return; }
    router.push(`/home/student/mock-exam/attempts/${payload.attemptId}`);
  }

  if (!data) return <div className="p-8 text-on-surface-variant">{error || "Đang tải bài..."}</div>;
  if (data.attempt.status === "SUBMITTED") {
    return (
      <div className="min-h-full bg-surface-container px-4 py-8">
        <div className="mx-auto max-w-4xl">
          <div className="rounded-3xl bg-surface-container-lowest p-7 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-primary">Result</p>
            <h1 className="mt-2 text-3xl font-extrabold text-on-surface">{data.attempt.examName}</h1>
            <p className="mt-6 text-6xl font-extrabold text-primary">{data.attempt.score}%</p>
            <p className="mt-2 text-on-surface-variant">{data.attempt.correctCount} / {data.attempt.totalQuestions} câu đúng</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">{data.attempt.sectionScores?.map((score) => <div key={score.section} className="rounded-xl bg-surface-container p-4"><p className="font-bold">{score.section}</p><p>{score.correct} / {score.total}</p></div>)}</div>
            <div className="mt-7 flex flex-wrap gap-3"><button onClick={retryWrong} className="rounded-xl bg-primary px-5 py-3 font-bold text-on-primary">Luyện lại câu sai</button><button onClick={() => router.push("/home/student/mock-exam")} className="rounded-xl border border-primary px-5 py-3 font-bold text-primary">Danh sách đề</button></div>
          </div>
          <div className="mt-6 grid gap-4">{questions.map((question) => <div key={question.id} className={`rounded-2xl border p-5 ${question.isCorrect ? "border-green-500/30 bg-green-50" : "border-error/30 bg-error-container/30"}`}><p className="font-extrabold">Câu {question.number} · {question.isCorrect ? "✓ Đúng" : "✕ Sai"}</p><p className="mt-2">{question.questionText}</p>{question.imageUrls.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{question.imageUrls.map((url) => <Image key={url} src={url} alt={`Hình câu ${question.number}`} width={240} height={180} unoptimized className="max-h-48 w-auto rounded-lg object-contain" />)}</div>}<p className="mt-2 text-sm">Đáp án của bạn: {String(question.answer ?? "—")}</p><p className="text-sm font-bold">Đáp án đúng: {String(question.correctAnswer?.value ?? "—")}</p>{question.audioUrl && <audio src={question.audioUrl} controls className="mt-3 w-full" />}{question.transcript && <p className="mt-3 text-sm text-on-surface-variant">Transcript: {question.transcript}</p>}</div>)}</div>
        </div>
      </div>
    );
  }
  if (!current) return <div className="p-8">Đề không có câu hỏi.</div>;
  const choiceType = ["SINGLE_CHOICE", "TRUE_FALSE", "IMAGE_CHOICE", "FILL_BLANK_CHOICE"].includes(current.questionType);
  const orderedAnswer = Array.isArray(answer) ? answer.map(String) : [];
  return (
    <div className="min-h-full bg-surface-container px-4 py-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-4 flex items-center justify-between"><div><p className="text-xs font-bold text-primary">{data.attempt.mode === "LEARNING" ? "学习模式" : "考试模式"}</p><h1 className="font-extrabold text-on-surface">{data.attempt.examName}</h1></div><span className="text-sm font-bold">{index + 1} / {questions.length}</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-surface-container-lowest"><div className="h-full bg-primary" style={{ width: `${((index + 1) / questions.length) * 100}%` }} /></div>
        <main className="mt-5 rounded-3xl bg-surface-container-lowest p-6 shadow-sm sm:p-8">
          {current.group?.passage && <div className="mb-5 whitespace-pre-wrap rounded-xl bg-surface-container p-4">{current.group.passage}</div>}
          {current.audioUrl && <audio key={current.audioUrl} src={current.audioUrl} controls className="mb-6 w-full" />}
          <p className="text-sm font-bold text-primary">Câu {current.number}</p><h2 className="mt-2 text-xl font-bold text-on-surface">{current.questionText}</h2>
          {current.imageUrls.length > 0 && <div className="mt-5 flex flex-wrap gap-3">{current.imageUrls.map((url) => <Image key={url} src={url} alt={`Hình minh họa câu ${current.number}`} width={360} height={240} unoptimized className="max-h-64 w-auto rounded-xl border border-outline-variant/30 object-contain" />)}</div>}
          {choiceType ? <div className="mt-6 grid gap-3">{current.options.map((option) => <button disabled={saving} key={option.id} onClick={() => choose(option.key)} className={`flex items-center gap-3 rounded-xl border p-4 text-left disabled:opacity-50 ${answer === option.key ? "border-primary bg-primary-container" : "border-outline-variant/30"}`}><span className="font-extrabold">{option.key}</span>{option.imageUrl && <Image src={option.imageUrl} alt="" width={80} height={80} unoptimized className="h-20 w-20 rounded-lg object-contain" />}<span>{option.text}</span></button>)}</div> : current.questionType === "SENTENCE_ORDERING" ? <div className="mt-6"><div className="min-h-16 rounded-xl border border-primary/30 bg-primary-container/30 p-3">{orderedAnswer.map((word, wordIndex) => <button key={`${word}-${wordIndex}`} onClick={() => { const next = orderedAnswer.filter((_, indexValue) => indexValue !== wordIndex); setAnswer(next); void save(next); }} className="m-1 rounded-lg bg-primary px-3 py-2 font-bold text-on-primary">{word}</button>)}</div><div className="mt-3 flex flex-wrap gap-2">{current.options.map((option) => <button key={option.id} onClick={() => { const next = [...orderedAnswer, option.text ?? option.key]; setAnswer(next); void save(next); }} className="rounded-lg border border-outline-variant px-3 py-2">{option.text ?? option.key}</button>)}</div></div> : <textarea value={typeof answer === "string" ? answer : JSON.stringify(answer)} onChange={(event) => setAnswer(event.target.value)} onBlur={() => { if (current.questionType === "MATCHING" && typeof answer === "string") { try { const parsed = JSON.parse(answer); setAnswer(parsed); void save(parsed); } catch { setError("Matching answer phải là JSON object hợp lệ"); } } else void save(); }} rows={4} className="mt-6 w-full rounded-xl border border-outline-variant/40 bg-surface p-4" placeholder={current.questionType === "MATCHING" ? "Nhập JSON mapping, ví dụ {\"A\":\"2\"}" : "Nhập đáp án..."} />}
          {feedback && <div className={`mt-5 rounded-xl p-4 ${feedback.isCorrect ? "bg-green-100 text-green-900" : "bg-error-container text-on-error-container"}`}><p className="font-extrabold">{feedback.isCorrect ? "Chính xác" : "Chưa đúng"}</p><p className="mt-1">Đáp án: {String(feedback.correctAnswer?.value ?? "")}</p>{feedback.transcript && <p className="mt-2 text-sm">Transcript: {feedback.transcript}</p>}{feedback.explanation && <p className="mt-1 text-sm">{feedback.explanation}</p>}</div>}
          {error && <div className="mt-4 rounded-xl bg-error-container p-3 text-sm text-on-error-container">{error}</div>}
          <div className="mt-7 flex flex-wrap justify-between gap-3"><button disabled={index === 0 || saving} onClick={() => setIndex((value) => Math.max(0, value - 1))} className="rounded-xl border px-5 py-3 font-bold disabled:opacity-40">Trước</button><div className="flex gap-3">{data.attempt.mode === "LEARNING" && <button disabled={!hasAnswer(answer) || saving} onClick={check} className="rounded-xl border border-primary px-5 py-3 font-bold text-primary disabled:opacity-40">Kiểm tra</button>}{index < questions.length - 1 ? <button disabled={saving} onClick={() => setIndex((value) => Math.min(questions.length - 1, value + 1))} className="rounded-xl bg-primary px-5 py-3 font-bold text-on-primary">Tiếp</button> : <button disabled={saving} onClick={submit} className="rounded-xl bg-primary px-5 py-3 font-bold text-on-primary">Nộp bài</button>}</div></div>
        </main>
      </div>
    </div>
  );
}
