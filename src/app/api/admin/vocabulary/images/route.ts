import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import {
  ALLOWED_VOCABULARY_IMAGE_TYPES,
  MAX_VOCABULARY_IMAGE_SIZE,
  removeVocabularyLibraryImages,
  storeVocabularyLibraryImage,
} from "@/lib/vocabulary-image-storage";
import { s3Service } from "@/lib/s3-service";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!await requireTeacher()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get("file");
  const chineseText = typeof formData.get("chineseText") === "string"
    ? String(formData.get("chineseText")).trim()
    : "";
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Thiếu file ảnh" }, { status: 400 });
  }
  if (!ALLOWED_VOCABULARY_IMAGE_TYPES.includes(file.type)) {
    return NextResponse.json({ error: "Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP" }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_VOCABULARY_IMAGE_SIZE) {
    return NextResponse.json({ error: "Ảnh phải có dung lượng từ 1 byte đến 5 MB" }, { status: 400 });
  }

  try {
    const key = await storeVocabularyLibraryImage(file, chineseText);
    return NextResponse.json({ url: await s3Service.getPresignedUrl(key), key }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_IMAGE_CONTENT") {
      return NextResponse.json({ error: "Nội dung file không phải ảnh hợp lệ" }, { status: 400 });
    }
    console.error("[vocabulary-image-upload]", error);
    return NextResponse.json({ error: "Không thể lưu ảnh" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!await requireTeacher()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  await removeVocabularyLibraryImages(Array.isArray(body?.urls) ? body.urls : []);
  return NextResponse.json({ success: true });
}
