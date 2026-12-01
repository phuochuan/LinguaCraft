import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { tenantAccessBySlug } from "@/lib/tenant-access";

const noStore = { "Cache-Control": "private, no-store" };
const siteSchema = z.object({
  headline: z.string().trim().min(5).max(180),
  intro: z.string().trim().min(20).max(2000),
  about: z.string().trim().max(5000),
  contactEmail: z.union([z.literal(""), z.email().trim().toLowerCase().max(254)]),
  published: z.boolean(),
});
type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "website.manage");
  if (!scope) return NextResponse.json({ error: "Không tìm thấy centre hoặc bạn không có quyền" }, { status: 404 });
  const site = await prisma.tenantPublicSite.findUnique({ where: { tenantId: scope.tenant.id } });
  return NextResponse.json({ site, centre: { name: scope.tenant.name, status: scope.tenant.status } }, { headers: noStore });
}

export async function PUT(request: Request, { params }: Context) {
  const { slug } = await params;
  const scope = await tenantAccessBySlug(slug, "website.manage", { write: true });
  if (!scope) return NextResponse.json({ error: "Không tìm thấy centre hoặc bạn không có quyền" }, { status: 404 });
  if (scope.tenant.status !== "ACTIVE" || ["RESTRICTED", "CANCELED"].includes(scope.tenant.billingStatus)) {
    return NextResponse.json({ error: "Centre đang tạm dừng chỉnh sửa website" }, { status: 403 });
  }
  const parsed = siteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Thông tin website không hợp lệ", details: parsed.error.flatten() }, { status: 400 });
  const { headline, intro, about, contactEmail, published } = parsed.data;
  const current = await prisma.tenantPublicSite.findUnique({ where: { tenantId: scope.tenant.id }, select: { publishedAt: true } });
  const publishedAt = published ? current?.publishedAt ?? new Date() : null;
  const site = await prisma.tenantPublicSite.upsert({
    where: { tenantId: scope.tenant.id },
    create: { tenantId: scope.tenant.id, headline, intro, about, contactEmail: contactEmail || null, publishedAt },
    update: { headline, intro, about, contactEmail: contactEmail || null, publishedAt },
  });
  return NextResponse.json({ site }, { headers: noStore });
}
