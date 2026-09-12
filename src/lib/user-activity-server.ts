import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { describeUserArea, isAllowedActivityPath } from "@/lib/user-activity";

const MAX_PATH_LENGTH = 512;

type LockedSession = {
  id: string;
  currentPath: string | null;
};

type LatestActivity = {
  id: string;
  path: string;
  lastSeenAt: Date;
};

export async function handleUserActivityHeartbeat(request: Request) {
  const session = await auth();
  if (!session?.user?.id || !session.user.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true },
  });
  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  if (!session.loginSessionId) {
    return NextResponse.json({ tracked: false });
  }

  let body: { pathname?: unknown; interacted?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu heartbeat không hợp lệ" }, { status: 400 });
  }

  const pathname = typeof body.pathname === "string" ? body.pathname.trim() : "";
  if (
    !isAllowedActivityPath(pathname, dbUser.role)
    || pathname.includes("?")
    || pathname.includes("#")
    || pathname.length > MAX_PATH_LENGTH
  ) {
    return NextResponse.json({ error: "Đường dẫn hoạt động không hợp lệ" }, { status: 400 });
  }

  const currentArea = describeUserArea(pathname, dbUser.role);
  const interacted = body.interacted === true;
  const tracked = await prisma.$transaction(async (tx) => {
    const [lockedSession] = await tx.$queryRaw<LockedSession[]>`
      SELECT id, "currentPath"
      FROM user_login_sessions
      WHERE id = ${session.loginSessionId}
        AND "userId" = ${dbUser.id}
        AND "logoutAt" IS NULL
        AND "revokedAt" IS NULL
        AND "expiresAt" > NOW()
      FOR UPDATE
    `;
    if (!lockedSession) return false;

    const [latestActivity] = await tx.$queryRaw<LatestActivity[]>`
      SELECT id, path, "lastSeenAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "lastSeenAt"
      FROM user_session_activities
      WHERE "sessionId" = ${lockedSession.id}
      ORDER BY "startedAt" DESC
      LIMIT 1
    `;

    await tx.$executeRaw`
      UPDATE user_login_sessions
      SET
        "lastHeartbeatAt" = NOW(),
        "lastInteractionAt" = CASE
          WHEN ${interacted} THEN NOW()
          ELSE "lastInteractionAt"
        END,
        "currentPath" = ${pathname},
        "currentArea" = ${currentArea},
        "updatedAt" = NOW()
      WHERE id = ${lockedSession.id}
    `;

    const continuingVisit = lockedSession.currentPath === pathname
      && latestActivity?.path === pathname
      && latestActivity.lastSeenAt.getTime() >= Date.now() - 10 * 60 * 1000;

    if (continuingVisit && latestActivity) {
      await tx.$executeRaw`
        UPDATE user_session_activities
        SET
          "lastSeenAt" = NOW(),
          "heartbeatCount" = "heartbeatCount" + 1,
          "interactionCount" = "interactionCount" + CASE WHEN ${interacted} THEN 1 ELSE 0 END
        WHERE id = ${latestActivity.id}
      `;
    } else {
      await tx.$executeRaw`
        INSERT INTO user_session_activities (
          id, "sessionId", "userId", path, area, "startedAt", "lastSeenAt",
          "heartbeatCount", "interactionCount"
        ) VALUES (
          ${randomUUID()}, ${lockedSession.id}, ${dbUser.id}, ${pathname}, ${currentArea},
          NOW(), NOW(), 1, ${interacted ? 1 : 0}
        )
      `;
    }

    return true;
  });

  return NextResponse.json({ tracked });
}
