import "server-only";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

/**
 * Platform authority is separate from the legacy teacher role. An empty or
 * missing allowlist denies every user. IDs are stable even if an email changes.
 */
export async function requirePlatformOwner() {
  const allowedIds = new Set(
    (process.env.PLATFORM_OWNER_USER_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId || !allowedIds.has(userId)) return null;

  return prisma.user.findFirst({
    where: { id: userId, enabled: true },
    select: { id: true, name: true, email: true },
  });
}
