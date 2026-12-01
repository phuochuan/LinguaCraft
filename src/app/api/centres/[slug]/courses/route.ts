import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";
import { TEACHING_LANGUAGE_CODES } from "@/lib/teaching-languages";

const noStore = { "Cache-Control": "private, no-store" };
const createCourseSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1200).optional().default(""),
  languageCode: z.enum(TEACHING_LANGUAGE_CODES),
  levelLabel: z.string().trim().max(60).optional().default(""),
});

type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "courses.manage");
  if (!scope) return NextResponse.json({ error: "Centre không tồn tại hoặc bạn không có quyền" }, { status: 404 });
  const courses = await prisma.tenantCourse.findMany({
    where: { tenantId: scope.tenant.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, description: true, languageCode: true, levelLabel: true, publishedRevisionId: true, createdAt: true },
  });
  return NextResponse.json({ courses }, { headers: noStore });
}

export async function POST(request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "courses.manage", { write: true });
  if (!scope) return NextResponse.json({ error: "Centre không tồn tại hoặc bạn không có quyền" }, { status: 404 });
  if (scope.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(scope.tenant.billingStatus)) {
    return NextResponse.json({ error: "Centre đang tạm dừng tạo nội dung mới" }, { status: 403 });
  }
  const parsed = createCourseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Thông tin khoá học không hợp lệ", details: parsed.error.flatten() }, { status: 400 });
  if (!scope.tenant.teachingLanguages.includes(parsed.data.languageCode)) {
    return NextResponse.json({ error: "Ngôn ngữ này chưa được cấu hình cho centre" }, { status: 400 });
  }
  const course = await prisma.tenantCourse.create({
    data: { tenantId: scope.tenant.id, ...parsed.data },
    select: { id: true, title: true, description: true, languageCode: true, levelLabel: true, publishedRevisionId: true, createdAt: true },
  });
  return NextResponse.json({ course }, { status: 201, headers: noStore });
}
