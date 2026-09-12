import assert from "node:assert/strict";
import type { HskLevel } from "@prisma/client";
import {
  buildClassLeaderboard,
  getHighestHskLevel,
  mergeClassLeaderboardMembersByUser,
  type ClassLeaderboardMember,
} from "./class-leaderboard";

function member(
  id: string,
  userId: string,
  classXp: number,
  joinedAt: string,
): ClassLeaderboardMember {
  return {
    id,
    classXp,
    joinedAt: new Date(joinedAt),
    xpAtJoin: 0,
    xpAtClose: null,
    user: {
      id: userId,
      name: userId,
      image: null,
      xp: classXp,
      level: "Học sinh mới",
      streakDays: 0,
      leaderboardNickname: userId,
    },
  };
}

function run() {
  assert.equal(getHighestHskLevel([]), null);
  assert.equal(
    getHighestHskLevel(["HSK1", null, "HSK3", "HSK2"] as Array<HskLevel | null>),
    "HSK3",
  );

  const merged = mergeClassLeaderboardMembersByUser([
    member("membership-a1", "student-a", 130, "2026-01-01T00:00:00.000Z"),
    member("membership-a2", "student-a", 180, "2026-02-01T00:00:00.000Z"),
    member("membership-b1", "student-b", 160, "2026-01-15T00:00:00.000Z"),
  ]);

  assert.equal(merged.length, 2, "a student in two same-level classes must only appear once");
  assert.equal(
    merged.find((entry) => entry.user.id === "student-a")?.classXp,
    180,
    "the highest membership XP should be used without summing duplicate counters",
  );

  const leaderboard = buildClassLeaderboard(merged, { includeAll: true });
  assert.deepEqual(
    leaderboard.map((entry) => [entry.userId, entry.xp, entry.rank]),
    [
      ["student-a", 180, 1],
      ["student-b", 160, 2],
    ],
  );

  console.log("class leaderboard tests passed");
}

run();
