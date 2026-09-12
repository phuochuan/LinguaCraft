import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";

export const AUTH_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const LAST_SEEN_WRITE_INTERVAL_MS = 5 * 60 * 1000;

type SessionStateRow = {
  lastSeenAt: Date;
  expiresAt: Date;
  logoutAt: Date | null;
  revokedAt: Date | null;
  enabled: boolean;
};

function firstHeaderValue(value: string | null) {
  return value?.split(",")[0]?.trim() || null;
}

function limited(value: string | null, maxLength: number) {
  return value ? value.slice(0, maxLength) : null;
}

export function getLoginRequestMetadata(request: Request) {
  const ipAddress = firstHeaderValue(request.headers.get("x-forwarded-for"))
    ?? firstHeaderValue(request.headers.get("x-real-ip"));

  return {
    ipAddress: limited(ipAddress, 64),
    userAgent: limited(request.headers.get("user-agent"), 512),
  };
}

export async function createUserLoginSession(userId: string, request: Request) {
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + AUTH_SESSION_MAX_AGE_SECONDS * 1000);
  const { ipAddress, userAgent } = getLoginRequestMetadata(request);

  await prisma.$executeRaw`
    INSERT INTO user_login_sessions
      (id, "userId", "loginAt", "lastSeenAt", "expiresAt", "ipAddress", "userAgent", "createdAt", "updatedAt")
    VALUES
      (${id}, ${userId}, NOW(), NOW(), ${expiresAt}, ${ipAddress}, ${userAgent}, NOW(), NOW())
  `;

  return id;
}

export async function validateAndTouchUserLoginSession(sessionId: string, userId: string) {
  const [session] = await prisma.$queryRaw<SessionStateRow[]>`
    SELECT
      s."lastSeenAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "lastSeenAt",
      s."expiresAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "expiresAt",
      s."logoutAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "logoutAt",
      s."revokedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "revokedAt",
      u.enabled
    FROM user_login_sessions s
    INNER JOIN users u ON u.id = s."userId"
    WHERE s.id = ${sessionId} AND s."userId" = ${userId}
    LIMIT 1
  `;

  const now = new Date();
  const valid = Boolean(
    session
      && session.enabled
      && !session.logoutAt
      && !session.revokedAt
      && session.expiresAt > now
  );

  if (valid && now.getTime() - session.lastSeenAt.getTime() >= LAST_SEEN_WRITE_INTERVAL_MS) {
    await prisma.$executeRaw`
      UPDATE user_login_sessions
      SET "lastSeenAt" = NOW(), "updatedAt" = NOW()
      WHERE id = ${sessionId}
        AND "logoutAt" IS NULL
        AND "revokedAt" IS NULL
        AND "expiresAt" > NOW()
    `;
  }

  return valid;
}

export async function closeUserLoginSession(sessionId: string, userId: string) {
  await prisma.$executeRaw`
    UPDATE user_login_sessions
    SET "logoutAt" = COALESCE("logoutAt", NOW()), "updatedAt" = NOW()
    WHERE id = ${sessionId}
      AND "userId" = ${userId}
      AND "revokedAt" IS NULL
  `;
}

export async function revokeUserLoginSessions(userId: string, reason: string) {
  return prisma.$executeRaw`
    UPDATE user_login_sessions
    SET "revokedAt" = NOW(), "revokeReason" = ${reason}, "updatedAt" = NOW()
    WHERE "userId" = ${userId}
      AND "logoutAt" IS NULL
      AND "revokedAt" IS NULL
      AND "expiresAt" > NOW()
  `;
}
