import { NextRequest, NextResponse } from "next/server";
import { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireTeacher } from "@/lib/admin-auth";
import { revokeUserLoginSessions } from "@/lib/user-login-session";

type AccountRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  enabled: boolean;
  passwordHash: string | null;
  passwordMustChange: boolean;
};

function isRole(value: unknown): value is Role {
  return value === "teacher" || value === "student";
}

function roleSql(role: Role) {
  return Prisma.sql`CAST(${role} AS "Role")`;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const teacher = await requireTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { userId } = await context.params;
  const [user] = await prisma.$queryRaw<AccountRow[]>`
    SELECT id, name, email, role, enabled, "passwordHash", "passwordMustChange"
    FROM users
    WHERE id = ${userId}
    LIMIT 1
  `;
  if (!user) {
    return NextResponse.json({ error: "Không tìm thấy account" }, { status: 404 });
  }

  const body = await req.json();
  const nextName = typeof body.name === "string" ? body.name.trim() : user.name;
  const nextEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : user.email;
  const nextRole = isRole(body.role) ? body.role : user.role;
  const enabled = typeof body.enabled === "boolean" ? body.enabled : user.enabled;

  if (!nextName || !nextEmail) {
    return NextResponse.json({ error: "Tên và email không hợp lệ" }, { status: 400 });
  }

  try {
    const [updated] = await prisma.$queryRaw<AccountRow[]>`
      UPDATE users
      SET
        name = ${nextName},
        email = ${nextEmail},
        role = ${roleSql(nextRole)},
        enabled = ${enabled},
        "updatedAt" = NOW()
      WHERE id = ${user.id}
      RETURNING id, name, email, role, enabled, "passwordHash", "passwordMustChange"
    `;

    if (!updated.enabled) {
      await revokeUserLoginSessions(updated.id, `Tài khoản bị vô hiệu hoá bởi ${teacher.email}`);
    }

    return NextResponse.json({
      account: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        enabled: updated.enabled,
        passwordSet: Boolean(updated.passwordHash),
        passwordMustChange: updated.passwordMustChange,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Không cập nhật được account";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
