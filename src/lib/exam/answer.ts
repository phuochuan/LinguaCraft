import type { ExamQuestionType, Prisma } from "@prisma/client";

function normalizeText(value: unknown): string {
  return String(value ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
}

function normalizeArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(normalizeText).filter(Boolean) : [];
}

function answerValue(spec: Prisma.JsonValue | null): unknown {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return null;
  return (spec as Record<string, unknown>).value ?? null;
}

export function isAnswerSpecValid(type: ExamQuestionType, spec: Prisma.JsonValue | null): boolean {
  const value = answerValue(spec);
  if (type === "MATCHING") return Boolean(value && typeof value === "object" && !Array.isArray(value));
  if (type === "SENTENCE_ORDERING") return normalizeArray(value).length > 0;
  return normalizeText(value).length > 0;
}

export function scoreExamAnswer(
  type: ExamQuestionType,
  spec: Prisma.JsonValue | null,
  submitted: Prisma.JsonValue,
): boolean {
  const expected = answerValue(spec);
  if (type === "MATCHING") {
    if (!expected || !submitted || typeof expected !== "object" || typeof submitted !== "object" ||
        Array.isArray(expected) || Array.isArray(submitted)) return false;
    const expectedPairs = Object.entries(expected).sort(([a], [b]) => a.localeCompare(b));
    const submittedPairs = Object.entries(submitted).sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify(expectedPairs) === JSON.stringify(submittedPairs);
  }
  if (type === "SENTENCE_ORDERING") {
    return JSON.stringify(normalizeArray(expected)) === JSON.stringify(normalizeArray(submitted));
  }
  return normalizeText(expected) === normalizeText(submitted);
}

export function publicAnswerSpec(spec: Prisma.JsonValue | null): Prisma.JsonValue | null {
  return spec;
}

