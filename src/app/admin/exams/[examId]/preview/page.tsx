"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

type Question = { id: string; number: number; section: string; part: string; questionType: string; questionText: string | null; passage: string | null; imageUrls: string[]; options: Array<{ key: string; text: string | null; imageUrl: string | null }>; audioUrl: string | null };

export default function AdminExamPreviewPage() {
  const { examId } = useParams<{ examId: string }>();
  const [data, setData] = useState<{ exam: { name: string; level: string; revision: number }; questions: Question[] } | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { fetch(`/api/admin/exams/${examId}/preview`, { cache: "no-store" }).then(async (response) => { const payload = await response.json(); if (!response.ok) throw new Error(payload.error); setData(payload); }).catch((reason) => setError(reason.message)); }, [examId]);
  if (!data) return <div className="p-8 text-on-surface-variant">{error || "Đang tải preview..."}</div>;
  const question = data.questions[index];
  if (!question) return <div className="p-8">Đề không có câu hỏi.</div>;
  return <div className="min-h-full bg-surface-container px-4 py-6"><div className="mx-auto max-w-4xl"><div className="mb-4 flex justify-between"><div><Link href={`/admin/exams/${examId}`} className="text-sm font-bold text-primary">← Quay lại Admin</Link><p className="mt-2 text-xs font-bold uppercase text-primary">Preview as Student · {question.section}</p><h1 className="font-extrabold">{data.exam.name}</h1></div><span className="font-bold">{index + 1} / {data.questions.length}</span></div><main className="rounded-3xl bg-surface-container-lowest p-6 shadow-sm sm:p-8">{question.passage && <div className="mb-5 rounded-xl bg-surface-container p-4">{question.passage}</div>}{question.audioUrl && <audio src={question.audioUrl} controls className="mb-5 w-full" />}<p className="text-sm font-bold text-primary">Câu {question.number} · {question.part}</p><h2 className="mt-2 text-xl font-bold">{question.questionText}</h2>{question.imageUrls.length > 0 && <div className="mt-5 flex flex-wrap gap-3">{question.imageUrls.map((url) => <Image key={url} src={url} alt={`Hình minh họa câu ${question.number}`} width={360} height={240} unoptimized className="max-h-64 w-auto rounded-xl border border-outline-variant/30 object-contain" />)}</div>}<div className="mt-6 grid gap-3">{question.options.map((option) => <button key={option.key} onClick={() => setAnswer(option.key)} className={`flex items-center gap-3 rounded-xl border p-4 text-left ${answer === option.key ? "border-primary bg-primary-container" : "border-outline-variant/30"}`}><strong>{option.key}</strong>{option.imageUrl && <Image src={option.imageUrl} alt={`Đáp án ${option.key}`} width={120} height={100} unoptimized className="h-24 w-28 rounded-lg object-contain" />}<span>{option.text}</span></button>)}</div><div className="mt-7 flex justify-between"><button disabled={index === 0} onClick={() => { setAnswer(""); setIndex((value) => value - 1); }} className="rounded-xl border px-5 py-3 font-bold disabled:opacity-40">Trước</button><button disabled={index === data.questions.length - 1} onClick={() => { setAnswer(""); setIndex((value) => value + 1); }} className="rounded-xl bg-primary px-5 py-3 font-bold text-on-primary disabled:opacity-40">Tiếp</button></div></main></div></div>;
}
