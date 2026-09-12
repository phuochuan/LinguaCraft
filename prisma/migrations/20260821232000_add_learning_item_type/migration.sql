CREATE TYPE "LearningItemType" AS ENUM ('WORD', 'PHRASE', 'SENTENCE', 'GRAMMAR');

ALTER TABLE "vocabulary"
ADD COLUMN "contentType" "LearningItemType" NOT NULL DEFAULT 'WORD';

CREATE INDEX "vocabulary_hskLevel_contentType_idx"
ON "vocabulary"("hskLevel", "contentType");
