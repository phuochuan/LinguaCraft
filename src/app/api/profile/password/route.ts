import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const requestSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8).max(72),
});

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT = 5;
const attempts = new Map<string, number[]>();

function consumeAttempt(userId: string) {
  const now = Date.now();
  const recent = (attempts.get(userId) ?? []).filter((timestamp) => now - timestamp < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    attempts.set(userId, recent);
    return false;
  }
  attempts.set(userId, [...recent, now]);
  return true;
}

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!session.loginSessionId) {
    return NextResponse.json(
      { error: "Phiên đăng nhập này quá cũ. Bạn đăng xuất rồi đăng nhập lại trước khi đổi mật khẩu nhé." },
      { status: 409 }
    );
  }
  if (!consumeAttempt(session.user.id)) {
    return NextResponse.json(
      { error: "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau 15 phút." },
      { status: 429 }
    );
  }

  const json = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(json);
  if (!parsed.success || Buffer.byteLength(parsed.data.newPassword, "utf8") > 72) {
    return NextResponse.json(
      { error: "Mật khẩu mới phải có từ 8 đến 72 ký tự." },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, passwordHash: true },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (!user.passwordHash) {
    return NextResponse.json(
      { error: "Tài khoản chưa có mật khẩu. Vui lòng liên hệ giáo viên để đặt mật khẩu." },
      { status: 409 }
    );
  }

  const currentPasswordMatches = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
  if (!currentPasswordMatches) {
    return NextResponse.json({ error: "Mật khẩu hiện tại không đúng." }, { status: 400 });
  }
  const reusesCurrentPassword = await bcrypt.compare(parsed.data.newPassword, user.passwordHash);
  if (reusesCurrentPassword) {
    return NextResponse.json({ error: "Mật khẩu mới phải khác mật khẩu hiện tại." }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordMustChange: false },
    });
    await tx.$executeRaw`
      UPDATE user_login_sessions
      SET "revokedAt" = NOW(),
          "revokeReason" = 'Mật khẩu được người dùng thay đổi',
          "updatedAt" = NOW()
      WHERE "userId" = ${user.id}
        AND id <> ${session.loginSessionId}
        AND "logoutAt" IS NULL
        AND "revokedAt" IS NULL
        AND "expiresAt" > NOW()
    `;
  });

  attempts.delete(user.id);
  return NextResponse.json({ ok: true });
}
