import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { s3Service } from "@/lib/s3-service";
import { generateZhAudio } from "@/lib/tts";
import { getChatbotConfig } from "@/lib/chatbot-settings";

export async function PUT(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "teacher") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (Number(request.headers.get("content-length")) > 6 * 1024 * 1024) {
    return NextResponse.json({ error: "Ảnh tối đa 5 MB" }, { status: 413 });
  }
  let form: FormData;
  try { form = await request.formData(); } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }
  const slogan = form.get("slogan");
  if (typeof slogan !== "string" || !slogan.trim() || slogan.trim().length > 300 || !/\p{Script=Han}/u.test(slogan)) {
    return NextResponse.json({ error: "Nhập slogan tiếng Trung từ 1 đến 300 ký tự" }, { status: 400 });
  }
  const image = form.get("image");
  const extensions: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
  if (image !== null && (!(image instanceof File) || !extensions[image.type] || !image.size || image.size > 5 * 1024 * 1024)) {
    return NextResponse.json({ error: "Chọn ảnh PNG, JPG, WebP hoặc GIF tối đa 5 MB" }, { status: 400 });
  }
  try {
    const audioKey = await generateZhAudio(slogan.trim(), "sentences");
    if (!audioKey) return NextResponse.json({ error: "Không tạo được giọng đọc tiếng Trung. Vui lòng thử lại." }, { status: 502 });
    let imageKey: string | null | undefined = form.get("resetImage") === "true" ? null : undefined;
    if (image instanceof File) {
      imageKey = await s3Service.uploadUnique({
        key: `images/chatbot/${randomUUID()}.${extensions[image.type]}`,
        body: Buffer.from(await image.arrayBuffer()), contentType: image.type,
      });
    }
    await prisma.appSetting.upsert({
      where: { id: "global" },
      create: { id: "global", chatbotSlogan: slogan.trim(), chatbotAudioKey: audioKey, chatbotImageKey: imageKey },
      update: { chatbotSlogan: slogan.trim(), chatbotAudioKey: audioKey, chatbotImageKey: imageKey },
    });
    return NextResponse.json(await getChatbotConfig(), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Không thể lưu cài đặt chatbox" }, { status: 500 });
  }
}
