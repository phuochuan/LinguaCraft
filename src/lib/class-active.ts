import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type IdRow = { id: string };
type CountRow = { count: bigint };

export async function getActiveClassIds(classIds?: string[]) {
  if (classIds && classIds.length === 0) return [];

  const rows = classIds
    ? await prisma.$queryRaw<IdRow[]>`
        SELECT id FROM classes
        WHERE "isActive" = true AND id IN (${Prisma.join(classIds)})
      `
    : await prisma.$queryRaw<IdRow[]>`
        SELECT id FROM classes
        WHERE "isActive" = true
      `;

  return rows.map((row) => row.id);
}

export async function getActiveClassIdsForUser(userId: string) {
  const rows = await prisma.$queryRaw<IdRow[]>`
    SELECT c.id
    FROM classes c
    JOIN class_members cm ON cm."classId" = c.id
    WHERE c."isActive" = true AND cm."userId" = ${userId}
  `;

  return rows.map((row) => row.id);
}

export async function findActiveClassIdByJoinCode(joinCode: string) {
  const rows = await prisma.$queryRaw<IdRow[]>`
    SELECT id FROM classes
    WHERE "joinCode" = ${joinCode.toUpperCase()} AND "isActive" = true
    LIMIT 1
  `;

  return rows[0]?.id ?? null;
}

export async function isClassActive(classId: string) {
  const rows = await prisma.$queryRaw<CountRow[]>`
    SELECT COUNT(*)::bigint AS count
    FROM classes
    WHERE id = ${classId} AND "isActive" = true
  `;

  return Number(rows[0]?.count ?? 0) > 0;
}

export async function countActiveClasses() {
  const rows = await prisma.$queryRaw<CountRow[]>`
    SELECT COUNT(*)::bigint AS count
    FROM classes
    WHERE "isActive" = true
  `;

  return Number(rows[0]?.count ?? 0);
}

export async function softDeleteClass(classId: string) {
  return prisma.$transaction(async (tx) => {
    const closedAt = new Date();
    const claimed = await tx.class.updateMany({
      where: { id: classId, isActive: true },
      data: { isActive: false, closedAt },
    });
    if (claimed.count !== 1) return 0;

    const members = await tx.classMember.findMany({
      where: { classId },
      select: { id: true, user: { select: { xp: true } } },
    });
    await Promise.all(members.map((member) => tx.classMember.update({
      where: { id: member.id },
      data: { xpAtClose: member.user.xp },
    })));
    return 1;
  });
}
