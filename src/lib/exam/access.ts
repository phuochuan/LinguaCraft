import type { HskLevel } from "@prisma/client";
import { getHighestHskLevel } from "@/lib/class-leaderboard";
import { prisma } from "@/lib/prisma";

export async function getStudentHighestActiveHskLevel(userId: string): Promise<HskLevel | null> {
  const memberships = await prisma.classMember.findMany({
    where: { userId, class: { isActive: true } },
    select: { class: { select: { course: { select: { hskLevel: true } } } } },
  });
  return getHighestHskLevel(memberships.map((membership) => membership.class.course?.hskLevel));
}
