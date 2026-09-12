import { NextResponse } from "next/server";
import { z } from "zod";
import { requireTeacher } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { jsonForResponse, slugifyExamName } from "@/lib/exam/util";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createExamSchema = z.object({
  name: z.string().trim().min(3).max(160),
  level: z.enum(["HSK1", "HSK2", "HSK3", "HSK4", "HSK5", "HSK6"]),
});

export async function GET() {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const exams = await prisma.exam.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      revisions: {
        orderBy: { version: "desc" },
        take: 1,
        include: {
          _count: { select: { questions: true, jobs: true } },
          jobs: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      },
    },
  });
  return NextResponse.json(jsonForResponse({ exams }));
}

export async function POST(request: Request) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let parsed: z.infer<typeof createExamSchema>;
  try {
    parsed = createExamSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Tên đề hoặc trình độ không hợp lệ" }, { status: 400 });
  }

  const slug = `${slugifyExamName(parsed.name)}-${Date.now().toString(36)}`;
  const exam = await prisma.exam.create({
    data: {
      name: parsed.name,
      slug,
      hskLevel: parsed.level,
      createdById: teacher.id,
      revisions: { create: { version: 1, status: "UPLOADING" } },
    },
    include: { revisions: true },
  });

  return NextResponse.json({
    examId: exam.id,
    revisionId: exam.revisions[0].id,
    status: exam.revisions[0].status,
  }, { status: 201 });
}
