ALTER TABLE "users"
ADD COLUMN "leaderboardNickname" TEXT;

CREATE UNIQUE INDEX "users_leaderboardNickname_key"
ON "users"("leaderboardNickname");
