import { notFound } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";
import { LessonCompletionButton } from "@/components/centres/LessonCompletionButton";

const snapshotSchema = z.object({
  title: z.string(),
  languageCode: z.string(),
  levelLabel: z.string().nullable(),
  chapters: z.array(z.object({
    id: z.string(), title: z.string(),
    lessons: z.array(z.object({
      id: z.string(), title: z.string(), body: z.string().nullable(),
      durationMins: z.number(), required: z.boolean(),
    })),
  })),
});

export default async function CentreLearningPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug);
  if (!scope || scope.membership.role !== "STUDENT") notFound();
  const enrollments = await prisma.tenantEnrollment.findMany({
    where: { tenantId: scope.tenant.id, studentMembershipId: scope.membership.id, status: "ACTIVE" },
    orderBy: { joinedAt: "desc" },
    include: { class: { include: { courseRevision: true } } },
  });
  const completed = await prisma.tenantLessonProgress.findMany({
    where: { tenantId: scope.tenant.id, enrollmentId: { in: enrollments.map((enrollment) => enrollment.id) } },
    select: { enrollmentId: true, lessonId: true },
  });
  const completedByEnrollment = new Map<string, Set<string>>();
  for (const item of completed) {
    if (!completedByEnrollment.has(item.enrollmentId)) completedByEnrollment.set(item.enrollmentId, new Set());
    completedByEnrollment.get(item.enrollmentId)?.add(item.lessonId);
  }

  return <main className="px-5 py-8 sm:px-8"><div className="mx-auto max-w-6xl">
    <p className="text-xs font-bold uppercase tracking-widest text-primary">LinguaCraft · {scope.tenant.name}</p>
    <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Lớp học của tôi</h1>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-on-surface-variant">Nội dung dưới đây là phiên bản khóa học được giao khi bạn vào lớp. Các cập nhật mới sẽ xuất hiện khi centre chuyển lớp sang phiên bản mới.</p>
    {!enrollments.length && <section className="mt-7 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-8 text-center"><span aria-hidden="true" className="material-symbols-outlined text-4xl text-primary">school</span><h2 className="mt-2 text-xl font-bold">Bạn chưa được ghi danh vào lớp</h2><p className="mt-2 text-sm text-on-surface-variant">Liên hệ centre để được ghi danh vào một lớp đang mở.</p><Link href={`/centres/${encodeURIComponent(slug)}`} className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-primary/30 px-4 font-bold text-primary">Về centre</Link></section>}
    <div className="mt-7 space-y-6">{enrollments.map((enrollment) => {
      const revision = enrollment.class.courseRevision;
      const parsed = snapshotSchema.safeParse(revision?.snapshot);
      const done = completedByEnrollment.get(enrollment.id) ?? new Set<string>();
      const totalLessons = parsed.success ? parsed.data.chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0) : 0;
      const currentLessonIds = new Set(parsed.success ? parsed.data.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => lesson.id)) : []);
      const doneCount = [...done].filter((lessonId) => currentLessonIds.has(lessonId)).length;
      return <section key={enrollment.id} className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">{enrollment.class.name}</p><h2 className="mt-2 text-2xl font-extrabold">{parsed.success ? parsed.data.title : "Học liệu khóa học"}</h2></div>{revision && <span className="rounded-full bg-primary-container px-3 py-1 text-xs font-bold text-on-primary-container">Phiên bản {revision.version}</span>}</div>
        {parsed.success && <div className="mt-4"><p className="text-sm font-semibold">Tiến độ: {doneCount}/{totalLessons} bài học</p><div role="progressbar" aria-label={`Tiến độ lớp ${enrollment.class.name}`} aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={totalLessons} className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container"><div className="h-full rounded-full bg-primary" style={{ width: `${totalLessons ? (doneCount / totalLessons) * 100 : 0}%` }} /></div></div>}
        {!parsed.success && <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Học liệu của lớp chưa sẵn sàng. Vui lòng liên hệ centre.</p>}
        {parsed.success && <ol className="mt-6 space-y-5">{parsed.data.chapters.map((chapter, chapterIndex) => <li key={chapter.id} className="rounded-xl border border-outline-variant/20 p-4"><h3 className="font-bold">{chapterIndex + 1}. {chapter.title}</h3><ol className="mt-3 space-y-3">{chapter.lessons.map((lesson, lessonIndex) => <li key={lesson.id} className="rounded-lg bg-surface-container-low p-4"><p className="font-semibold">{chapterIndex + 1}.{lessonIndex + 1} {lesson.title}</p><p className="mt-1 text-xs text-on-surface-variant">{lesson.durationMins} phút · {lesson.required ? "Bắt buộc" : "Tùy chọn"}</p>{lesson.body && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-on-surface-variant">{lesson.body}</p>}<LessonCompletionButton slug={slug} enrollmentId={enrollment.id} lessonId={lesson.id} completed={done.has(lesson.id)} canComplete={enrollment.class.status === "ACTIVE"} /></li>)}</ol></li>)}</ol>}
      </section>;
    })}</div>
  </div></main>;
}
