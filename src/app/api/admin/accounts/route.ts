import { NextRequest, NextResponse } from "next/server";
import { Prisma, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { requireTeacher } from "@/lib/admin-auth";
import { revokeUserLoginSessions } from "@/lib/user-login-session";

type AccountRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  image: string | null;
  createdAt: Date;
  updatedAt: Date;
  classCount: bigint;
  enabled: boolean;
  passwordHash: string | null;
  passwordMustChange: boolean;
};

function isRole(value: unknown): value is Role {
  return value === "teacher" || value === "student";
}

function generateTemporaryPassword() {
  return `Fun@${Math.random().toString(36).slice(2, 8)}${Date.now().toString().slice(-4)}`;
}

function roleSql(role: Role) {
  return Prisma.sql`CAST(${role} AS "Role")`;
}

export async function GET(req: NextRequest) {
  const teacher = await requireTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const role = searchParams.get("role")?.trim() ?? "";
  const filters: Prisma.Sql[] = [];

  if (q) {
    const like = `%${q}%`;
    filters.push(Prisma.sql`(u.name ILIKE ${like} OR u.email ILIKE ${like})`);
  }
  if (isRole(role)) {
    filters.push(Prisma.sql`u.role = ${roleSql(role)}`);
  }

  const whereSql = filters.length
    ? Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`
    : Prisma.empty;

  const [users, totalUsers, totalStudents, totalTeachers, disabledRows, missingPasswordRows] =
    await Promise.all([
      prisma.$queryRaw<AccountRow[]>`
        SELECT
          u.id,
          u.name,
          u.email,
          u.role,
          u.image,
          u."createdAt",
          u."updatedAt",
          u.enabled,
          u."passwordHash",
          u."passwordMustChange",
          COUNT(cm.id) AS "classCount"
        FROM users u
        LEFT JOIN class_members cm ON cm."userId" = u.id
        ${whereSql}
        GROUP BY u.id
        ORDER BY u."createdAt" DESC
      `,
      prisma.user.count(),
      prisma.user.count({ where: { role: "student" } }),
      prisma.user.count({ where: { role: "teacher" } }),
      prisma.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*) AS count FROM users WHERE enabled = false`,
      prisma.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*) AS count FROM users WHERE "passwordHash" IS NULL`,
    ]);

  const accounts = users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    classCount: Number(user.classCount),
    enabled: user.enabled,
    passwordSet: Boolean(user.passwordHash),
    passwordMustChange: user.passwordMustChange,
  }));

  return NextResponse.json({
    accounts,
    stats: {
      totalUsers,
      totalStudents,
      totalTeachers,
      disabledCount: Number(disabledRows[0]?.count ?? 0),
      missingPasswordCount: Number(missingPasswordRows[0]?.count ?? 0),
    },
  });
}

export async function POST(req: NextRequest) {
  const teacher = await requireTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body.role;
  const password = typeof body.password === "string" ? body.password.trim() : "";

  if (!name || !email || !isRole(role)) {
    return NextResponse.json({ error: "Thiếu thông tin bắt buộc" }, { status: 400 });
  }

  const temporaryPassword = !password;
  const finalPassword = password || generateTemporaryPassword();
  const passwordHash = await bcrypt.hash(finalPassword, 12);

  try {
    const [user] = await prisma.$queryRaw<AccountRow[]>`
      INSERT INTO users (id, name, email, role, "passwordHash", enabled, "passwordMustChange", "createdAt", "updatedAt")
      VALUES (${randomUUID()}, ${name}, ${email}, ${roleSql(role)}, ${passwordHash}, true, ${temporaryPassword}, NOW(), NOW())
      ON CONFLICT (email) DO UPDATE SET
        name = EXCLUDED.name,
        role = EXCLUDED.role,
        "passwordHash" = EXCLUDED."passwordHash",
        enabled = true,
        "passwordMustChange" = EXCLUDED."passwordMustChange",
        "updatedAt" = NOW()
      RETURNING id, name, email, role, image, "createdAt", "updatedAt", enabled, "passwordHash", "passwordMustChange", 0::bigint AS "classCount"
    `;
    await revokeUserLoginSessions(user.id, `Thông tin đăng nhập được cấp lại bởi ${teacher.email}`);

    return NextResponse.json(
      {
        account: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          enabled: user.enabled,
          passwordSet: Boolean(user.passwordHash),
          passwordMustChange: user.passwordMustChange,
        },
        temporaryPassword: finalPassword,
        passwordTemporary: temporaryPassword,
      },
      { status: 201 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Không tạo được account";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
