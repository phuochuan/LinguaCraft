import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { deleteManagedMedia, resolveMediaUrl } from "@/lib/media-storage";
import { s3Service } from "@/lib/s3-service";
import { buildContentObjectKey } from "@/lib/s3-object-key.cjs";

const MAX_SIZE   = 2 * 1024 * 1024; // 2 MB
const ALLOWED    = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: { profile: { select: { avatar: true } } },
  });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const formData = await req.formData();
  const file     = formData.get("avatar") as File | null;

  if (!file) {
    // Allow removing the avatar
    await prisma.userProfile.upsert({
      where:  { userId: user.id },
      create: { userId: user.id, avatar: null },
      update: { avatar: null },
    });
    await deleteManagedMedia(user.profile?.avatar).catch((error) => {
      console.error("[avatar-delete]", error instanceof Error ? error.message : error);
    });
    return NextResponse.json({ avatar: null });
  }

  if (!ALLOWED.includes(file.type)) {
    return NextResponse.json(
      { error: "Chỉ hỗ trợ định dạng JPEG, PNG, WebP, GIF." },
      { status: 400 }
    );
  }

  if (file.size > MAX_SIZE) {
    return NextResponse.json(
      { error: "Kích thước tối đa là 2 MB." },
      { status: 400 }
    );
  }

  const extensions: Record<string, string> = {
    "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  };
  const baseKey = buildContentObjectKey({
    directory: "images/avatars",
    text: `${user.name}_${user.id.slice(-8)}`,
    extension: extensions[file.type],
  });

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);
  const objectKey = await s3Service.uploadUnique({
    key: baseKey,
    body: buffer,
    contentType: file.type,
    cacheControl: "private, max-age=31536000, immutable",
  });

  await prisma.userProfile.upsert({
    where:  { userId: user.id },
    create: { userId: user.id, avatar: objectKey },
    update: { avatar: objectKey },
  });

  await deleteManagedMedia(user.profile?.avatar).catch((error) => {
    console.error("[avatar-delete]", error instanceof Error ? error.message : error);
  });

  return NextResponse.json({ avatar: await resolveMediaUrl(objectKey) });
}
