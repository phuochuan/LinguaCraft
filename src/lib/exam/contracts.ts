import { z } from "zod";

export const normalizedWordSchema = z.object({
  text: z.string(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().positive(),
}).refine((word) => word.endMs > word.startMs, "Word timestamp is invalid");

export const normalizedSegmentSchema = z.object({
  id: z.string().min(1),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().positive(),
  text: z.string(),
  words: z.array(normalizedWordSchema),
}).refine((segment) => segment.endMs > segment.startMs, "Segment timestamp is invalid");

export const normalizedTranscriptSchema = z.object({
  schemaVersion: z.literal(1),
  language: z.string().min(1),
  languageProbability: z.number().min(0).max(1).nullable().optional(),
  durationMs: z.number().int().positive(),
  text: z.string(),
  segments: z.array(normalizedSegmentSchema),
  warnings: z.array(z.string()).default([]),
});

export type NormalizedTranscript = z.infer<typeof normalizedTranscriptSchema>;

export const pdfBlockKindSchema = z.enum([
  "SECTION",
  "PART",
  "INSTRUCTION",
  "QUESTION",
  "OPTION",
  "ANSWER",
  "TEXT",
]);

export const examPdfImageSchema = z.object({
  id: z.string().min(1),
  page: z.number().int().positive(),
  order: z.number().int().nonnegative(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  checksum: z.string().regex(/^[a-f0-9]{64}$/u),
  assetId: z.string().min(1).nullable().default(null),
});

export const examPdfStructureSchema = z.object({
  schemaVersion: z.literal(1),
  imageExtractionVersion: z.literal(1).optional(),
  totalPages: z.number().int().positive(),
  pages: z.array(z.object({
    page: z.number().int().positive(),
    text: z.string(),
    images: z.array(examPdfImageSchema).default([]),
    blocks: z.array(z.object({
      id: z.string().min(1),
      kind: pdfBlockKindSchema,
      text: z.string(),
      order: z.number().int().nonnegative(),
      questionNumber: z.number().int().positive().nullable().optional(),
      optionKey: z.string().nullable().optional(),
      lines: z.array(z.number().int().positive()),
    })),
  })),
  warnings: z.array(z.string()).default([]),
});

export type ExamPdfStructure = z.infer<typeof examPdfStructureSchema>;

export const mappedOptionSchema = z.object({
  key: z.string().min(1).max(8),
  text: z.string().nullable().default(null),
  sourceIds: z.array(z.string()).default([]),
  imageSourceId: z.string().min(1).nullable().default(null),
});

export const mappedQuestionSchema = z.object({
  questionNumber: z.number().int().positive(),
  section: z.enum(["LISTENING", "READING", "WRITING"]),
  partKey: z.string().min(1),
  partTitle: z.string().min(1),
  questionType: z.enum([
    "SINGLE_CHOICE",
    "TRUE_FALSE",
    "IMAGE_CHOICE",
    "FILL_BLANK_CHOICE",
    "FILL_BLANK_TEXT",
    "MATCHING",
    "SENTENCE_ORDERING",
  ]),
  groupKey: z.string().nullable().default(null),
  groupTitle: z.string().nullable().default(null),
  passage: z.string().nullable().default(null),
  questionText: z.string().nullable().default(null),
  options: z.array(mappedOptionSchema).default([]),
  correctAnswer: z.unknown().nullable().default(null),
  explanation: z.string().nullable().default(null),
  transcript: z.string().nullable().default(null),
  audio: z.object({
    segmentIds: z.array(z.string()).default([]),
    suggestedStartMs: z.number().int().nonnegative(),
    suggestedEndMs: z.number().int().positive(),
  }).refine((audio) => audio.suggestedEndMs > audio.suggestedStartMs).nullable().default(null),
  sourceIds: z.array(z.string()).default([]),
  imageSourceIds: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  warnings: z.array(z.string()).default([]),
});

export const examMappingSchema = z.object({
  schemaVersion: z.literal(1),
  imageMappingVersion: z.literal(1).optional(),
  questions: z.array(mappedQuestionSchema),
  unmatchedPdfNodeIds: z.array(z.string()).default([]),
  unmatchedAudioSegmentIds: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
});

export type ExamMapping = z.infer<typeof examMappingSchema>;
