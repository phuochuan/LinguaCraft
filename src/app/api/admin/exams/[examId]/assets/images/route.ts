import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { safeFilename } from "@/lib/exam/util";
import { prisma } from "@/lib/prisma";
import { s3Service } from "@/lib/s3-service";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ examId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId } = await params;
  const formData = await request.formData();
  const file = formData.get("file");
  const revisionId = formData.get("revisionId");
  if (!(file instanceof File) || typeof revisionId !== "string" || !revisionId) {
    return NextResponse.json({ error: "Thiếu file ảnh hoặc revision" }, { status: 400 });
  }
  const extension = IMAGE_EXTENSIONS[file.type];
  if (!extension) {
    return NextResponse.json({ error: "Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF" }, { status: 415 });
  }
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Ảnh phải có dung lượng từ 1 byte đến 5 MB" }, { status: 413 });
  }
  const revision = await prisma.examRevision.findFirst({
    where: { id: revisionId, examId, status: { notIn: ["PUBLISHED", "SUPERSEDED"] } },
    select: { id: true },
  });
  if (!revision) return NextResponse.json({ error: "Revision không tồn tại hoặc không còn chỉnh sửa được" }, { status: 404 });

  const assetId = randomUUID();
  const objectKey = `exams/${examId}/revisions/${revision.id}/images/uploads/${assetId}.${extension}`;
  try {
    await s3Service.upload({
      key: objectKey,
      body: Buffer.from(await file.arrayBuffer()),
      contentType: file.type,
      cacheControl: "private, max-age=31536000, immutable",
    });
    const asset = await prisma.examAsset.create({
      data: {
        id: assetId,
        examId,
        revisionId: revision.id,
        kind: "EXTRACTED_IMAGE",
        status: "READY",
        objectKey,
        originalFilename: safeFilename(file.name),
        mimeType: file.type,
        sizeBytes: BigInt(file.size),
        metadata: { sourceId: `uploaded-${assetId}`, uploadedById: teacher.id },
      },
    });
    return NextResponse.json({
      image: {
        id: asset.id,
        sourceId: `uploaded-${assetId}`,
        page: null,
        order: null,
        width: null,
        height: null,
        label: asset.originalFilename,
        url: await s3Service.getPresignedUrl(asset.objectKey),
      },
    }, { status: 201 });
  } catch (error) {
    console.error("[exam-image-upload] Upload failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Không thể tải ảnh lên" }, { status: 500 });
  }
}
