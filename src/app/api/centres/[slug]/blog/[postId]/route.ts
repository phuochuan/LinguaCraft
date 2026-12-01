import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const noStore = { "Cache-Control": "private, no-store" };
const editSchema = z.object({
  title: z.string().trim().min(5).max(180),
  excerpt: z.string().trim().min(20).max(320),
  body: z.string().trim().min(40).max(50000),
  published: z.boolean(),
});
type Context = { params: Promise<{ slug: string; postId: string }> };

async function editablePost(params: Context["params"]) {
  const { slug, postId } = await params;
  const scope = await tenantAccessBySlug(slug, "website.manage", { write: true });
  if (!scope) return null;
  const post = await prisma.tenantBlogPost.findFirst({ where: { id: postId, tenantId: scope.tenant.id } });
  return post ? { scope, post } : null;
}

export async function PATCH(request: Request, { params }: Context) {
  const access = await editablePost(params);
  if (!access) return NextResponse.json({ error: "Không tìm thấy bài viết trong centre" }, { status: 404 });
  if (access.scope.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(access.scope.tenant.billingStatus)) {
    return NextResponse.json({ error: "Centre đang tạm dừng chỉnh sửa blog" }, { status: 403 });
  }
  const parsed = editSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bài viết không hợp lệ", details: parsed.error.flatten() }, { status: 400 });
  const { published, ...fields } = parsed.data;
  const post = await prisma.tenantBlogPost.update({ where: { id: access.post.id }, data: {
    ...fields, status: published ? "PUBLISHED" : "DRAFT",
    publishedAt: published ? access.post.publishedAt ?? new Date() : null,
  } });
  return NextResponse.json({ post }, { headers: noStore });
}

export async function DELETE(_request: Request, { params }: Context) {
  const access = await editablePost(params);
  if (!access) return NextResponse.json({ error: "Không tìm thấy bài viết trong centre" }, { status: 404 });
  if (access.scope.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(access.scope.tenant.billingStatus)) {
    return NextResponse.json({ error: "Centre đang tạm dừng chỉnh sửa blog" }, { status: 403 });
  }
  await prisma.tenantBlogPost.delete({ where: { id: access.post.id } });
  return NextResponse.json({ ok: true }, { headers: noStore });
}
