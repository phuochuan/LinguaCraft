// src/app/api/admin/upload/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { s3Service } from "@/lib/s3-service";
import { buildUploadedObjectKey } from "@/lib/s3-object-key.cjs";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData  = await req.formData();
  const file      = formData.get("file");
  const rawType   = formData.get("type");
  const type      = rawType === "image" || rawType === "audio" ? rawType : null;
  const label     = typeof formData.get("label") === "string" ? String(formData.get("label")).trim() : "";

  if (!(file instanceof File) || !type) {
    return NextResponse.json({ error: "Thiếu file hoặc type" }, { status: 400 });
  }

  // Validate
  const MAX_SIZE = type === "image" ? 5 * 1024 * 1024 : 10 * 1024 * 1024; // 5MB / 10MB
  if (file.size === 0 || file.size > MAX_SIZE) {
    return NextResponse.json({
      error: `File quá lớn. Giới hạn: ${type === "image" ? "5MB" : "10MB"}`,
    }, { status: 400 });
  }

  const ALLOWED_TYPES = {
    image: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    audio: ["audio/mpeg", "audio/mp3", "audio/wav", "audio/ogg", "audio/m4a"],
  };

  if (!ALLOWED_TYPES[type].includes(file.type)) {
    return NextResponse.json({
      error: `Định dạng không hỗ trợ. Cho phép: ${ALLOWED_TYPES[type].join(", ")}`,
    }, { status: 400 });
  }

  // Tạo tên file unique
  const extensionByMime: Record<string, string> = {
    "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
    "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/ogg": "ogg", "audio/m4a": "m4a",
  };
  const baseKey = buildUploadedObjectKey({
    directory: type === "image" ? "images/uploads" : "audio/uploads",
    label,
    originalFilename: file.name,
    extension: extensionByMime[file.type],
  });

  const arrayBuffer = await file.arrayBuffer();
  const buffer      = Buffer.from(arrayBuffer);

  try {
    const objectKey = await s3Service.uploadUnique({
      key: baseKey,
      body: buffer,
      contentType: file.type,
      cacheControl: "private, max-age=31536000, immutable",
    });
    const url = await s3Service.getPresignedUrl(objectKey);
    return NextResponse.json({
      url,
      key: objectKey,
      fileName: objectKey.slice(objectKey.lastIndexOf("/") + 1),
      type,
      size: file.size,
      mimeType: file.type,
    });
  } catch (error) {
    console.error("[media-upload] S3 upload failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Lỗi upload file" }, { status: 500 });
  }

}
