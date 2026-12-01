CREATE TYPE "TenantBlogStatus" AS ENUM ('DRAFT', 'PUBLISHED');

CREATE TABLE "tenant_public_sites" (
  "tenantId" TEXT NOT NULL,
  "headline" TEXT NOT NULL,
  "intro" TEXT NOT NULL,
  "about" TEXT,
  "contactEmail" TEXT,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenant_public_sites_pkey" PRIMARY KEY ("tenantId")
);
ALTER TABLE "tenant_public_sites" ADD CONSTRAINT "tenant_public_sites_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "tenant_blog_posts" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "excerpt" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "status" "TenantBlogStatus" NOT NULL DEFAULT 'DRAFT',
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenant_blog_posts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tenant_blog_posts_tenantId_slug_key" ON "tenant_blog_posts"("tenantId", "slug");
CREATE INDEX "tenant_blog_posts_tenantId_status_publishedAt_idx" ON "tenant_blog_posts"("tenantId", "status", "publishedAt");
ALTER TABLE "tenant_blog_posts" ADD CONSTRAINT "tenant_blog_posts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
