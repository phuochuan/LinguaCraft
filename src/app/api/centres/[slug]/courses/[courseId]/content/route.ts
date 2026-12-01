import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const noStore = { "Cache-Control": "private, no-store" };
const createSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("chapter"), title: z.string().trim().min(2).max(160) }),
  z.object({
    kind: z.literal("lesson"), chapterId: z.string().min(1),
    title: z.string().trim().min(2).max(160),
    body: z.string().trim().max(10000).optional().default(""),
    durationMins: z.number().int().min(1).max(240),
    required: z.boolean(),
  }),
]);
const editSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("chapter"), id: z.string().min(1), title: z.string().trim().min(2).max(160) }),
  z.object({
    kind: z.literal("lesson"), id: z.string().min(1),
    title: z.string().trim().min(2).max(160),
    body: z.string().trim().max(10000),
    durationMins: z.number().int().min(1).max(240),
    required: z.boolean(),
  }),
]);
type Context = { params: Promise<{ slug: string; courseId: string }> };

async function authorizedCourse(params: Context["params"], write = false) {
  const { slug, courseId } = await params;
  const scope = await tenantAccessBySlug(slug, "courses.manage", { write });
  if (!scope) return null;
  const course = await prisma.tenantCourse.findFirst({
    where: { id: courseId, tenantId: scope.tenant.id },
    select: { id: true, tenantId: true, title: true, languageCode: true, levelLabel: true, description: true },
  });
  return course ? { scope, course } : null;
}

export async function GET(_request: Request, { params }: Context) {
  const access = await authorizedCourse(params);
  if (!access) return NextResponse.json({ error: "Không tìm thấy khoá học trong centre này" }, { status: 404 });
  const chapters = await prisma.tenantChapter.findMany({
    where: { tenantId: access.scope.tenant.id, courseId: access.course.id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true, title: true, sortOrder: true,
      lessons: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, title: true, body: true, durationMins: true, required: true, sortOrder: true },
      },
    },
  });
  return NextResponse.json({ course: access.course, chapters }, { headers: noStore });
}

export async function POST(request: Request, { params }: Context) {
  const access = await authorizedCourse(params, true);
  if (!access) return NextResponse.json({ error: "Không tìm thấy khoá học trong centre này" }, { status: 404 });
  if (access.scope.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(access.scope.tenant.billingStatus)) {
    return NextResponse.json({ error: "Centre đang tạm dừng chỉnh sửa học liệu" }, { status: 403 });
  }
  if (!access.scope.tenant.teachingLanguages.includes(access.course.languageCode)) {
    return NextResponse.json({ error: "Ngôn ngữ khoá học không còn được cấu hình cho centre" }, { status: 403 });
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Thông tin học liệu không hợp lệ", details: parsed.error.flatten() }, { status: 400 });
  if (parsed.data.kind === "chapter") {
    const item = await prisma.$transaction(async (tx) => {
      const count = await tx.tenantChapter.count({ where: { tenantId: access.course.tenantId, courseId: access.course.id } });
      return tx.tenantChapter.create({ data: { tenantId: access.course.tenantId, courseId: access.course.id, title: parsed.data.title, sortOrder: count } });
    });
    return NextResponse.json({ item }, { status: 201, headers: noStore });
  }
  const chapter = await prisma.tenantChapter.findFirst({
    where: { id: parsed.data.chapterId, tenantId: access.course.tenantId, courseId: access.course.id },
    select: { id: true },
  });
  if (!chapter) return NextResponse.json({ error: "Chương không thuộc khoá học này" }, { status: 404 });
  const lessonInput = parsed.data;
  const lesson = await prisma.$transaction(async (tx) => {
    const count = await tx.tenantLesson.count({ where: { tenantId: access.course.tenantId, chapterId: chapter.id } });
    return tx.tenantLesson.create({ data: {
      tenantId: access.course.tenantId, chapterId: chapter.id, sortOrder: count,
      title: lessonInput.title, body: lessonInput.body,
      durationMins: lessonInput.durationMins, required: lessonInput.required,
    } });
  });
  return NextResponse.json({ item: lesson }, { status: 201, headers: noStore });
}

export async function PATCH(request: Request, { params }: Context) {
  const access = await authorizedCourse(params, true);
  if (!access) return NextResponse.json({ error: "Không tìm thấy khoá học trong centre này" }, { status: 404 });
  if (access.scope.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(access.scope.tenant.billingStatus)) {
    return NextResponse.json({ error: "Centre đang tạm dừng chỉnh sửa học liệu" }, { status: 403 });
  }
  if (!access.scope.tenant.teachingLanguages.includes(access.course.languageCode)) {
    return NextResponse.json({ error: "Ngôn ngữ khoá học không còn được cấu hình cho centre" }, { status: 403 });
  }
  const parsed = editSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Thông tin học liệu không hợp lệ", details: parsed.error.flatten() }, { status: 400 });
  if (parsed.data.kind === "chapter") {
    const result = await prisma.tenantChapter.updateMany({
      where: { id: parsed.data.id, tenantId: access.course.tenantId, courseId: access.course.id },
      data: { title: parsed.data.title },
    });
    if (result.count === 0) return NextResponse.json({ error: "Không tìm thấy chương trong khoá học" }, { status: 404 });
  } else {
    const result = await prisma.tenantLesson.updateMany({
      where: { id: parsed.data.id, tenantId: access.course.tenantId, chapter: { courseId: access.course.id } },
      data: { title: parsed.data.title, body: parsed.data.body, durationMins: parsed.data.durationMins, required: parsed.data.required },
    });
    if (result.count === 0) return NextResponse.json({ error: "Không tìm thấy bài học trong khoá học" }, { status: 404 });
  }
  return NextResponse.json({ ok: true }, { headers: noStore });
}
