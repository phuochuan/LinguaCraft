import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const noStore = { "Cache-Control": "private, no-store" };
export const createBlogSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(90),
  title: z.string().trim().min(5).max(180),
  excerpt: z.string().trim().min(20).max(320),
  body: z.string().trim().min(40).max(50000),
  published: z.boolean(),
});
type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "website.manage");
  if (!scope) return NextResponse.json({ error: "Không tìm thấy centre hoặc bạn không có quyền" }, { status: 404 });
  const posts = await prisma.tenantBlogPost.findMany({
    where: { tenantId: scope.tenant.id }, orderBy: { updatedAt: "desc" },
    select: { id: true, slug: true, title: true, excerpt: true, body: true, status: true, publishedAt: true, updatedAt: true },
  });
  return NextResponse.json({ posts }, { headers: noStore });
}

export async function POST(request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "website.manage", { write: true });
  if (!scope) return NextResponse.json({ error: "Không tìm thấy centre hoặc bạn không có quyền" }, { status: 404 });
  if (scope.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(scope.tenant.billingStatus)) {
    return NextResponse.json({ error: "Centre đang tạm dừng chỉnh sửa blog" }, { status: 403 });
  }
  const parsed = createBlogSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bài viết không hợp lệ", details: parsed.error.flatten() }, { status: 400 });
  const { published, ...fields } = parsed.data;
  try {
    const post = await prisma.tenantBlogPost.create({
      data: { tenantId: scope.tenant.id, ...fields, status: published ? "PUBLISHED" : "DRAFT", publishedAt: published ? new Date() : null },
    });
    return NextResponse.json({ post }, { status: 201, headers: noStore });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Slug bài viết đã tồn tại trong centre" }, { status: 409 });
    }
    throw error;
  }
}
