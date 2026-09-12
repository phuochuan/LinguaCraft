export type FlashcardRating = "again" | "hard" | "good" | "easy";

export type ReviewBucket = "overdue" | "oneDay" | "twoThreeDays" | "oneWeek" | "oneMonth";
export type FlashcardBucketName = ReviewBucket | "new";

export type FlashcardLevelMeta = {
  level: number;
  label: string;
  sub: string;
  color: string;
  colorText: string;
};

export type FlashcardReviewRecord = {
  timesCorrect: number;
  timesWrong: number;
  interval: number;
  nextReviewAt: Date;
  easeFactor: number;
};

export type FlashcardSchedule = {
  interval: number;
  easeFactor: number;
};

export const FLASHCARD_RATINGS: FlashcardRating[] = ["again", "hard", "good", "easy"];
export const NEW_WORDS_PER_SESSION = 20;
export const FREE_REVIEW_WORDS_PER_SESSION = 30;
export const MAX_FLASHCARD_INTERVAL_DAYS = 30;
export const FLASHCARD_LEVELS: FlashcardLevelMeta[] = [
  { level: 0, label: "Từ mới", sub: "Sẵn sàng học", color: "bg-gray-300", colorText: "text-gray-500" },
  { level: 1, label: "Đến hạn", sub: "Ôn ngay", color: "bg-red-500", colorText: "text-red-600" },
  { level: 2, label: "1 ngày", sub: "Ngày mai", color: "bg-orange-500", colorText: "text-orange-600" },
  { level: 3, label: "2-3 ngày", sub: "Tuần này", color: "bg-amber-500", colorText: "text-amber-700" },
  { level: 4, label: "1 tuần", sub: "Đang vững", color: "bg-green-500", colorText: "text-green-700" },
  { level: 5, label: "1 tháng+", sub: "Đã thuộc", color: "bg-blue-500", colorText: "text-blue-700" },
];

export function isFlashcardRating(value: unknown): value is FlashcardRating {
  return typeof value === "string" && FLASHCARD_RATINGS.includes(value as FlashcardRating);
}

export function parseFlashcardRating(body: { rating?: unknown; correct?: unknown }): FlashcardRating | null {
  if (isFlashcardRating(body.rating)) return body.rating;
  if (body.rating !== undefined) return null;
  if (typeof body.correct === "boolean") return body.correct ? "good" : "again";
  return null;
}

export function isCorrectRating(rating: FlashcardRating): boolean {
  return rating !== "again";
}

export function hasStartedFlashcardReview(record: Pick<FlashcardReviewRecord, "timesCorrect" | "timesWrong">): boolean {
  return record.timesCorrect > 0 || record.timesWrong > 0;
}

export function classifyFlashcardBucket(
  record: Pick<FlashcardReviewRecord, "timesCorrect" | "timesWrong" | "interval" | "nextReviewAt">,
  now: Date = new Date()
): FlashcardBucketName {
  if (!hasStartedFlashcardReview(record)) return "new";
  if (record.nextReviewAt <= now || record.interval <= 0) return "overdue";
  if (record.interval === 1) return "oneDay";
  if (record.interval >= 2 && record.interval <= 3) return "twoThreeDays";
  if (record.interval >= 4 && record.interval <= 7) return "oneWeek";
  return "oneMonth";
}

export function bucketToLevel(bucket: FlashcardBucketName): number {
  if (bucket === "new") return 0;
  if (bucket === "overdue") return 1;
  if (bucket === "oneDay") return 2;
  if (bucket === "twoThreeDays") return 3;
  if (bucket === "oneWeek") return 4;
  return 5;
}

export function needsImmediateReview(
  record: Pick<FlashcardReviewRecord, "timesCorrect" | "timesWrong" | "interval" | "nextReviewAt">,
  now: Date = new Date()
): boolean {
  return hasStartedFlashcardReview(record) && classifyFlashcardBucket(record, now) === "overdue";
}

export function scheduleExistingFlashcard(existing: FlashcardReviewRecord, rating: FlashcardRating): FlashcardSchedule {
  const oldEase = existing.easeFactor;
  const oldInterval = Math.max(existing.interval, 1);

  if (rating === "again") {
    return {
      interval: 1,
      easeFactor: Math.max(1.3, oldEase - 0.2),
    };
  }

  if (rating === "hard") {
    return {
      interval: clampFlashcardInterval(Math.ceil(oldInterval * 1.2)),
      easeFactor: Math.max(1.3, oldEase - 0.05),
    };
  }

  if (rating === "good") {
    return {
      interval: clampFlashcardInterval(oldInterval <= 1 ? 3 : Math.round(oldInterval * oldEase)),
      easeFactor: Math.max(1.3, oldEase + 0.1),
    };
  }

  return {
    interval: clampFlashcardInterval(oldInterval <= 1 ? 5 : Math.round(oldInterval * (oldEase + 0.5))),
    easeFactor: Math.max(1.3, oldEase + 0.2),
  };
}

export function scheduleNewFlashcard(rating: FlashcardRating): FlashcardSchedule {
  if (rating === "again") return { interval: 1, easeFactor: 2.3 };
  if (rating === "hard") return { interval: 1, easeFactor: 2.45 };
  if (rating === "good") return { interval: 3, easeFactor: 2.6 };
  return { interval: 5, easeFactor: 2.7 };
}

export function buildNextReviewAt(interval: number, now: Date = new Date()): Date {
  return new Date(now.getTime() + clampFlashcardInterval(interval) * 24 * 60 * 60 * 1000);
}

export function clampFlashcardInterval(interval: number): number {
  if (!Number.isFinite(interval)) return MAX_FLASHCARD_INTERVAL_DAYS;
  return Math.min(MAX_FLASHCARD_INTERVAL_DAYS, Math.max(1, Math.round(interval)));
}

export function calculateMasteryPercentage(levelCounts: Record<number, number>, totalVocab: number): number {
  if (totalVocab <= 0) return 0;
  const mastered = (levelCounts[4] ?? 0) + (levelCounts[5] ?? 0);
  return Math.round((mastered / totalVocab) * 100);
}

export function selectFreeReviewWords<T extends { nextReviewAt: string | Date }>(
  words: T[],
  limit: number = FREE_REVIEW_WORDS_PER_SESSION
): T[] {
  return [...words]
    .sort((a, b) => new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime())
    .slice(0, limit);
}
