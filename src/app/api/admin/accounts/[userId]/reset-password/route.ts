import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireTeacher } from "@/lib/admin-auth";
import { revokeUserLoginSessions } from "@/lib/user-login-session";

function generateTemporaryPassword() {
  return `Fun@${Math.random().toString(36).slice(2, 8)}${Date.now().toString().slice(-4)}`;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const teacher = await requireTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { userId } = await context.params;
  const [user] = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id
    FROM users
    WHERE id = ${userId}
    LIMIT 1
  `;
  if (!user) {
    return NextResponse.json({ error: "Không tìm thấy account" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const temporary = typeof body.temporary === "boolean" ? body.temporary : true;
  const password = typeof body.password === "string" && body.password.trim()
    ? body.password.trim()
    : generateTemporaryPassword();
  const passwordHash = await bcrypt.hash(password, 12);

  await prisma.$executeRaw`
    UPDATE users
    SET "passwordHash" = ${passwordHash},
        "passwordMustChange" = ${temporary},
        enabled = true,
        "updatedAt" = NOW()
    WHERE id = ${user.id}
  `;
  await revokeUserLoginSessions(user.id, `Mật khẩu được đặt lại bởi ${teacher.email}`);

  return NextResponse.json({
    ok: true,
    temporaryPassword: password,
    passwordTemporary: temporary,
  });
}
