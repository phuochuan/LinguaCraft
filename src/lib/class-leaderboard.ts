import type { HskLevel } from "@prisma/client";

export type ClassLeaderboardMember = {
  id: string;
  joinedAt: Date;
  xpAtJoin: number;
  xpAtClose: number | null;
  classXp: number;
  user: {
    id: string;
    name: string;
    image: string | null;
    xp: number;
    level: string;
    streakDays: number;
    leaderboardNickname: string | null;
  };
};

export type ClassLeaderboardEntry = {
  memberId: string;
  userId: string;
  name: string;
  image: string | null;
  level: string;
  streakDays: number;
  joinedAt: Date;
  xp: number;
  rank: number;
};

export const LEADERBOARD_MIN_EXCLUSIVE_XP = 100;

const HSK_LEVEL_ORDER: Record<HskLevel, number> = {
  HSK1: 1,
  HSK2: 2,
  HSK3: 3,
  HSK4: 4,
  HSK5: 5,
  HSK6: 6,
};

export function getHighestHskLevel(
  levels: Array<HskLevel | null | undefined>,
): HskLevel | null {
  let highest: HskLevel | null = null;

  for (const level of levels) {
    if (!level) continue;
    if (!highest || HSK_LEVEL_ORDER[level] > HSK_LEVEL_ORDER[highest]) {
      highest = level;
    }
  }

  return highest;
}

export function mergeClassLeaderboardMembersByUser(
  members: ClassLeaderboardMember[],
): ClassLeaderboardMember[] {
  const membersByUserId = new Map<string, ClassLeaderboardMember>();

  for (const member of members) {
    const current = membersByUserId.get(member.user.id);
    if (
      !current
      || member.classXp > current.classXp
      || (member.classXp === current.classXp && member.joinedAt < current.joinedAt)
    ) {
      membersByUserId.set(member.user.id, member);
    }
  }

  return [...membersByUserId.values()];
}

export function getLeaderboardDisplayName(realName: string, nickname: string | null) {
  if (nickname?.trim()) return nickname.trim();
  const characters = Array.from(realName.trim());
  const firstLetter = characters[0]?.toLocaleUpperCase("vi-VN") ?? "?";
  return `${firstLetter}${"*".repeat(Math.max(0, characters.length - 1))}`;
}

export function buildClassLeaderboard(
  members: ClassLeaderboardMember[],
  options: { includeAll?: boolean; revealRealNames?: boolean } = {},
) {
  const sorted = members
    .filter((member) => options.includeAll || member.classXp > LEADERBOARD_MIN_EXCLUSIVE_XP)
    .map((member) => ({
      memberId: member.id,
      userId: member.user.id,
      name: options.revealRealNames
        ? member.user.name
        : getLeaderboardDisplayName(member.user.name, member.user.leaderboardNickname),
      image: member.user.image,
      level: member.user.level,
      streakDays: member.user.streakDays,
      joinedAt: member.joinedAt,
      xp: Math.max(0, member.classXp),
    }))
    .sort((a, b) => b.xp - a.xp || a.joinedAt.getTime() - b.joinedAt.getTime());

  let previousXP: number | null = null;
  let previousRank = 0;
  return sorted.map((entry, index): ClassLeaderboardEntry => {
    const rank = previousXP === entry.xp ? previousRank : index + 1;
    previousXP = entry.xp;
    previousRank = rank;
    return { ...entry, rank };
  });
}
