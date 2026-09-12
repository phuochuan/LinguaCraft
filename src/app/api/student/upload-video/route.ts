import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { s3Service } from "@/lib/s3-service";
import { buildUploadedObjectKey } from "@/lib/s3-object-key.cjs";

const MAX_SIZE   = 50 * 1024 * 1024; // 50 MB
const ALLOWED    = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo"];
const EXTENSION_BY_MIME: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/x-msvideo": "avi",
};

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
  if (!dbUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const formData = await req.formData();
  const file     = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Thiếu file" }, { status: 400 });
  }

  if (!ALLOWED.includes(file.type)) {
    return NextResponse.json(
      { error: "Chỉ hỗ trợ định dạng MP4, WebM, MOV, AVI." },
      { status: 400 }
    );
  }

  if (file.size === 0 || file.size > MAX_SIZE) {
    return NextResponse.json(
      { error: "File quá lớn. Giới hạn: 50 MB." },
      { status: 400 }
    );
  }

  const baseKey = buildUploadedObjectKey({
    directory: `videos/assignments/${dbUser.id}`,
    originalFilename: file.name,
    extension: EXTENSION_BY_MIME[file.type],
  });

  try {
    const objectKey = await s3Service.uploadUnique({
      key: baseKey,
      body: Buffer.from(await file.arrayBuffer()),
      contentType: file.type,
      cacheControl: "private, max-age=31536000, immutable",
    });
    const url = await s3Service.getPresignedUrl(objectKey);

    return NextResponse.json({
      url,
      key: objectKey,
      fileName: objectKey.slice(objectKey.lastIndexOf("/") + 1),
      size: file.size,
      mimeType: file.type,
    });
  } catch (error) {
    console.error("[assignment-video-upload] S3 upload failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Lỗi upload video" }, { status: 500 });
  }
}
