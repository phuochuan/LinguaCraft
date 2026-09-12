import type { PdfVocabularyParseResult } from "./types";

export const VOCABULARY_IMPORT_JOB_TTL_MS = 24 * 60 * 60 * 1000;

export type VocabularyImportJobStage =
  | "queued"
  | "parsing_pdf"
  | "refining_vocabulary"
  | "preparing_preview"
  | "completed"
  | "failed";

export type VocabularyImportJobResult = Omit<PdfVocabularyParseResult, "pages">;

export interface VocabularyImportJobEvent {
  id: string;
  status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
  stage: VocabularyImportJobStage;
  progress: number;
  error: string | null;
  updatedAt: string;
}

export interface VocabularyImportJobCreated {
  jobId: string;
  eventsUrl: string;
  statusUrl: string;
  resultUrl: string;
}
