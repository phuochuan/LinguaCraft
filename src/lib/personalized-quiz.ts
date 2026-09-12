export const PERSONALIZED_QUIZ_KIND = "class-personalized";

export type QuizVocabularyProgress = {
  vocabularyId: string;
  timesCorrect: number;
  timesWrong: number;
  nextReviewAt: Date;
  lastSeenAt: Date;
};

type VocabularyWithId = { id: string };

export type ApprovedAiQuestionCandidate = {
  id: string;
  vocabularyId: string;
  type: string;
  questionText: string;
  correctAnswer: string;
  options: unknown;
  explanation?: string | null;
  imageUrl?: string | null;
};

export type NormalizedAiQuestion = Omit<ApprovedAiQuestionCandidate, "options"> & {
  options: string[];
  correctAnswer: string;
};

export const SUPPORTED_PERSONALIZED_AI_QUESTION_TYPES = [
  "MULTIPLE_CHOICE",
  "FILL_BLANK",
  "LISTENING",
  "TRANSLATION",
] as const;

export type PersonalizedAiQuestionType =
  (typeof SUPPORTED_PERSONALIZED_AI_QUESTION_TYPES)[number];

function normalizeText(value: unknown): string {
  return String(value ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
}

function cleanOptionPrefix(value: string): string {
  return value.replace(/^[A-D][.:)]\s*/u, "").trim();
}

export function normalizeApprovedAiQuestion(
  candidate: ApprovedAiQuestionCandidate,
): NormalizedAiQuestion | null {
  const questionText = normalizeText(candidate.questionText);
  if (!SUPPORTED_PERSONALIZED_AI_QUESTION_TYPES.includes(
    candidate.type as PersonalizedAiQuestionType,
  )) return null;
  const correctAnswer = cleanOptionPrefix(normalizeText(candidate.correctAnswer));
  if (!questionText || questionText.length > 1_000 || !correctAnswer) return null;
  if (!Array.isArray(candidate.options)) return null;

  const options = candidate.options
    .filter((option): option is string => typeof option === "string")
    .map((option) => cleanOptionPrefix(normalizeText(option)))
    .filter((option) => option.length > 0 && option.length <= 500);
  const uniqueOptions = [...new Set(options)];
  if (uniqueOptions.length < 2 || uniqueOptions.length > 4 || uniqueOptions.length !== options.length) {
    return null;
  }
  if (uniqueOptions.filter((option) => option === correctAnswer).length !== 1) return null;

  return {
    ...candidate,
    questionText,
    correctAnswer,
    options: uniqueOptions,
  };
}

export function selectAiQuestionsForVocabulary(
  vocabularyIds: string[],
  candidates: ApprovedAiQuestionCandidate[],
  ratio = 0.7,
  random: () => number = Math.random,
): Map<string, NormalizedAiQuestion> {
  const selectedVocabularyIds = new Set(vocabularyIds);
  const candidatesByVocabularyId = new Map<string, NormalizedAiQuestion[]>();
  for (const candidate of candidates) {
    if (!selectedVocabularyIds.has(candidate.vocabularyId)) continue;
    const normalized = normalizeApprovedAiQuestion(candidate);
    if (!normalized) continue;
    const existing = candidatesByVocabularyId.get(candidate.vocabularyId) ?? [];
    existing.push(normalized);
    candidatesByVocabularyId.set(candidate.vocabularyId, existing);
  }

  const eligibleVocabularyIds = shuffle(
    vocabularyIds.filter((id) => candidatesByVocabularyId.has(id)),
    random,
  );
  const safeRatio = Math.min(1, Math.max(0, ratio));
  const targetCount = eligibleVocabularyIds.length > 0 && safeRatio > 0
    ? Math.min(eligibleVocabularyIds.length, Math.max(1, Math.floor(vocabularyIds.length * safeRatio)))
    : 0;

  const usageByType = new Map<string, number>();
  return new Map(eligibleVocabularyIds.slice(0, targetCount).map((vocabularyId) => {
    const choices = candidatesByVocabularyId.get(vocabularyId) ?? [];
    const leastUsedCount = Math.min(...choices.map((choice) => usageByType.get(choice.type) ?? 0));
    const leastUsedChoices = choices.filter(
      (choice) => (usageByType.get(choice.type) ?? 0) === leastUsedCount,
    );
    const selectedIndex = Math.min(
      leastUsedChoices.length - 1,
      Math.floor(random() * leastUsedChoices.length),
    );
    const selected = leastUsedChoices[selectedIndex];
    usageByType.set(selected.type, (usageByType.get(selected.type) ?? 0) + 1);
    return [vocabularyId, selected];
  }));
}

function shuffle<T>(items: T[], random: () => number): T[] {
  return [...items]
    .map((item) => ({ item, order: random() }))
    .sort((left, right) => left.order - right.order)
    .map(({ item }) => item);
}

export function selectPersonalizedVocabulary<T extends VocabularyWithId>(
  vocabulary: T[],
  progressRows: QuizVocabularyProgress[],
  limit: number,
  now = new Date(),
  random: () => number = Math.random,
): T[] {
  const progressByVocabularyId = new Map(
    progressRows.map((progress) => [progress.vocabularyId, progress]),
  );

  const priority = (item: T) => {
    const progress = progressByVocabularyId.get(item.id);
    if (!progress || progress.timesCorrect + progress.timesWrong === 0) return 2;
    if (progress.nextReviewAt <= now || progress.timesWrong > progress.timesCorrect) return 3;
    return 1;
  };

  const buckets = new Map<number, T[]>([[3, []], [2, []], [1, []]]);
  for (const item of vocabulary) buckets.get(priority(item))?.push(item);

  return [3, 2, 1]
    .flatMap((bucket) => shuffle(buckets.get(bucket) ?? [], random))
    .slice(0, Math.max(0, limit));
}

export function isPersonalizedQuizQuestions(value: unknown): boolean {
  if (!Array.isArray(value) || value.length === 0) return false;
  return value.every((question) => {
    if (!question || typeof question !== "object") return false;
    const candidate = question as Record<string, unknown>;
    return candidate.quizKind === PERSONALIZED_QUIZ_KIND || (
      (typeof candidate.answer === "string" && candidate.correctAnswer === undefined) ||
      (typeof candidate.correctAnswer === "string" && typeof candidate.originalAnswer === "string")
    );
  });
}
