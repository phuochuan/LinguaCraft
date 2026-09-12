import assert from "node:assert/strict";
import {
  buildNextReviewAt,
  bucketToLevel,
  calculateMasteryPercentage,
  classifyFlashcardBucket,
  MAX_FLASHCARD_INTERVAL_DAYS,
  scheduleExistingFlashcard,
  scheduleNewFlashcard,
  selectFreeReviewWords,
} from "./flashcard";

function run() {
  const now = new Date("2026-05-17T00:00:00.000Z");

  assert.equal(
    classifyFlashcardBucket(
      {
        timesCorrect: 0,
        timesWrong: 0,
        interval: 0,
        nextReviewAt: now,
      },
      now
    ),
    "new",
    "introduced words should stay in the new bucket"
  );

  assert.equal(
    classifyFlashcardBucket(
      {
        timesCorrect: 1,
        timesWrong: 0,
        interval: 3,
        nextReviewAt: new Date("2026-05-16T00:00:00.000Z"),
      },
      now
    ),
    "overdue",
    "reviewed words due before now should be overdue"
  );

  assert.equal(bucketToLevel("new"), 0);
  assert.equal(bucketToLevel("oneWeek"), 4);

  const firstReview = scheduleNewFlashcard("good");
  assert.deepEqual(firstReview, { interval: 3, easeFactor: 2.6 });

  const hardExisting = scheduleExistingFlashcard(
    {
      timesCorrect: 2,
      timesWrong: 1,
      interval: 3,
      nextReviewAt: now,
      easeFactor: 2.5,
    },
    "hard"
  );
  assert.deepEqual(hardExisting, { interval: 4, easeFactor: 2.45 });

  const cappedExisting = scheduleExistingFlashcard(
    {
      timesCorrect: 12,
      timesWrong: 0,
      interval: 2_884_458,
      nextReviewAt: now,
      easeFactor: 4.3,
    },
    "easy"
  );
  assert.equal(cappedExisting.interval, MAX_FLASHCARD_INTERVAL_DAYS);

  const nextReviewAt = buildNextReviewAt(3, now);
  assert.equal(nextReviewAt.toISOString(), "2026-05-20T00:00:00.000Z");

  const cappedNextReviewAt = buildNextReviewAt(2_884_458, now);
  assert.equal(cappedNextReviewAt.toISOString(), "2026-06-16T00:00:00.000Z");

  assert.equal(
    calculateMasteryPercentage({ 0: 4, 1: 2, 2: 1, 3: 1, 4: 3, 5: 2 }, 13),
    38,
    "mastery should only count level 4 and 5"
  );

  const freeReviewWords = selectFreeReviewWords(
    Array.from({ length: 35 }, (_, index) => ({
      id: index,
      nextReviewAt: new Date(now.getTime() + (35 - index) * 60_000).toISOString(),
    }))
  );
  assert.equal(freeReviewWords.length, 30, "free review sessions should be capped at 30 words");
  assert.equal(freeReviewWords[0]?.id, 34, "the nearest review date should be selected first");
  assert.equal(freeReviewWords[29]?.id, 5, "later review dates should stay outside the session");

  console.log("flashcard tests passed");
}

run();
