import { NextRequest, NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { groupActivityPeriods } from "@/lib/user-activity";

type HistoryUser = {
  id: string;
  name: string;
  email: string;
  role: "teacher" | "student";
};

type ActivityHistoryRow = {
  id: string;
  sessionId: string;
  path: string;
  area: string;
  startedAt: Date;
  lastSeenAt: Date;
  heartbeatCount: number;
  interactionCount: number;
  sessionLoginAt: Date;
  userAgent: string | null;
  ipAddress: string | null;
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { sessionId } = await context.params;
  const [user] = await prisma.$queryRaw<HistoryUser[]>`
    SELECT u.id, u.name, u.email, u.role
    FROM user_login_sessions s
    JOIN users u ON u.id = s."userId"
    WHERE s.id = ${sessionId}
    LIMIT 1
  `;
  if (!user) return NextResponse.json({ error: "Phiên đăng nhập không tồn tại" }, { status: 404 });

  const activities = await prisma.$queryRaw<ActivityHistoryRow[]>`
    SELECT
      a.id,
      a."sessionId",
      a.path,
      a.area,
      a."startedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "startedAt",
      a."lastSeenAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "lastSeenAt",
      a."heartbeatCount",
      a."interactionCount",
      s."loginAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "sessionLoginAt",
      s."userAgent",
      s."ipAddress"
    FROM user_session_activities a
    JOIN user_login_sessions s ON s.id = a."sessionId"
    WHERE a."userId" = ${user.id}
    ORDER BY a."startedAt" DESC
    LIMIT 200
  `;

  return NextResponse.json({ user, activities, periods: groupActivityPeriods(activities) });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { sessionId } = await context.params;
  const body = await req.json().catch(() => ({}));
  const reason = typeof body.reason === "string" && body.reason.trim()
    ? body.reason.trim().slice(0, 200)
    : `Thu hồi bởi ${teacher.email}`;

  const affected = await prisma.$executeRaw`
    UPDATE user_login_sessions
    SET "revokedAt" = NOW(), "revokeReason" = ${reason}, "updatedAt" = NOW()
    WHERE id = ${sessionId}
      AND "logoutAt" IS NULL
      AND "revokedAt" IS NULL
      AND "expiresAt" > NOW()
  `;

  if (!affected) {
    return NextResponse.json({ error: "Phiên không còn hoạt động hoặc không tồn tại" }, { status: 409 });
  }

  return NextResponse.json({ ok: true });
}
