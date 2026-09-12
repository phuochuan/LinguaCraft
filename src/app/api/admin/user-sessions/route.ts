import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireTeacher } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

type SessionRow = {
  id: string | null;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: "teacher" | "student";
  loginAt: Date | null;
  lastSeenAt: Date | null;
  lastHeartbeatAt: Date | null;
  lastInteractionAt: Date | null;
  currentPath: string | null;
  currentArea: string | null;
  expiresAt: Date | null;
  logoutAt: Date | null;
  revokedAt: Date | null;
  revokeReason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
};

const STATUS_FILTERS: Record<string, Prisma.Sql> = {
  valid: Prisma.sql`s."logoutAt" IS NULL AND s."revokedAt" IS NULL AND s."expiresAt" > NOW()`,
  active: Prisma.sql`s."logoutAt" IS NULL AND s."revokedAt" IS NULL AND s."expiresAt" > NOW()`,
  logged_out: Prisma.sql`s."logoutAt" IS NOT NULL`,
  revoked: Prisma.sql`s."revokedAt" IS NOT NULL`,
  expired: Prisma.sql`s."logoutAt" IS NULL AND s."revokedAt" IS NULL AND s."expiresAt" <= NOW()`,
  untracked: Prisma.sql`s.id IS NULL`,
};

const PRESENCE_FILTERS: Record<string, Prisma.Sql> = {
  online: Prisma.sql`
    s."logoutAt" IS NULL AND s."revokedAt" IS NULL AND s."expiresAt" > NOW()
    AND s."lastHeartbeatAt" >= NOW() - INTERVAL '2 minutes'
    AND s."lastInteractionAt" >= NOW() - INTERVAL '5 minutes'
  `,
  idle: Prisma.sql`
    s."logoutAt" IS NULL AND s."revokedAt" IS NULL AND s."expiresAt" > NOW()
    AND s."lastHeartbeatAt" >= NOW() - INTERVAL '2 minutes'
    AND (s."lastInteractionAt" IS NULL OR s."lastInteractionAt" < NOW() - INTERVAL '5 minutes')
  `,
  offline: Prisma.sql`
    s."logoutAt" IS NULL AND s."revokedAt" IS NULL AND s."expiresAt" > NOW()
    AND (s."lastHeartbeatAt" IS NULL OR s."lastHeartbeatAt" < NOW() - INTERVAL '2 minutes')
  `,
};

export async function GET(req: NextRequest) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const status = searchParams.get("status")?.trim() ?? "";
  const presence = searchParams.get("presence")?.trim() ?? "";
  const filters: Prisma.Sql[] = [];

  if (q) {
    const like = `%${q}%`;
    filters.push(Prisma.sql`(u.name ILIKE ${like} OR u.email ILIKE ${like} OR s."ipAddress" ILIKE ${like})`);
  }
  if (STATUS_FILTERS[status]) filters.push(STATUS_FILTERS[status]);
  if (PRESENCE_FILTERS[presence]) filters.push(PRESENCE_FILTERS[presence]);

  const whereSql = filters.length
    ? Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`
    : Prisma.empty;

  const [sessions, stats] = await Promise.all([
    prisma.$queryRaw<SessionRow[]>`
      SELECT
        s.id,
        u.id AS "userId",
        u.name AS "userName",
        u.email AS "userEmail",
        u.role AS "userRole",
        s."loginAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "loginAt",
        s."lastSeenAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "lastSeenAt",
        s."lastHeartbeatAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "lastHeartbeatAt",
        s."lastInteractionAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "lastInteractionAt",
        s."currentPath",
        s."currentArea",
        s."expiresAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "expiresAt",
        s."logoutAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "logoutAt",
        s."revokedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "revokedAt",
        s."revokeReason",
        s."ipAddress",
        s."userAgent"
      FROM users u
      LEFT JOIN user_login_sessions s ON s."userId" = u.id
      ${whereSql}
      ORDER BY
        COALESCE(s."lastHeartbeatAt", s."lastSeenAt", s."loginAt") DESC NULLS LAST,
        u."createdAt" DESC
      LIMIT 200
    `,
    prisma.$queryRaw<{
      total: bigint;
      valid: bigint;
      onlineUsers: bigint;
      activeToday: bigint;
      revoked: bigint;
    }[]>`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (
          WHERE "logoutAt" IS NULL AND "revokedAt" IS NULL AND "expiresAt" > NOW()
        ) AS valid,
        COUNT(DISTINCT "userId") FILTER (
          WHERE "logoutAt" IS NULL
            AND "revokedAt" IS NULL
            AND "expiresAt" > NOW()
            AND "lastHeartbeatAt" >= NOW() - INTERVAL '2 minutes'
            AND "lastInteractionAt" >= NOW() - INTERVAL '5 minutes'
        ) AS "onlineUsers",
        COUNT(DISTINCT "userId") FILTER (
          WHERE ("lastHeartbeatAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
            = (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
        ) AS "activeToday",
        COUNT(*) FILTER (WHERE "revokedAt" IS NOT NULL) AS revoked
      FROM user_login_sessions
    `,
  ]);

  const summary = stats[0];
  return NextResponse.json({
    sessions,
    stats: {
      total: Number(summary?.total ?? 0),
      valid: Number(summary?.valid ?? 0),
      onlineUsers: Number(summary?.onlineUsers ?? 0),
      activeToday: Number(summary?.activeToday ?? 0),
      revoked: Number(summary?.revoked ?? 0),
    },
  });
}
