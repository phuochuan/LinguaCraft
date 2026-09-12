export const MAX_VOCABULARY_PDF_SIZE_BYTES = 20 * 1024 * 1024;
export const MAX_IMPORT_VOCABULARIES = 100;
export const MAX_IMAGES_PER_VOCABULARY = 6;
export const LEARNING_ITEM_TYPES = ["WORD", "PHRASE", "SENTENCE", "GRAMMAR"] as const;

export type LearningItemTypeValue = typeof LEARNING_ITEM_TYPES[number];

export interface ParsedVocabularyImage {
  id: string;
  dataUrl: string;
  width: number;
  height: number;
  x: number | null;
  y: number | null;
  page: number;
}

export interface ParsedVocabulary {
  chinese: string;
  pinyin: string | null;
  meaning: string | null;
  contentType: LearningItemTypeValue;
  images: ParsedVocabularyImage[];
  source: {
    page: number;
    lines?: number[];
  };
  confidence: number;
  duplicate?: boolean;
}

export interface VocabularyImportPageError {
  page: number;
  reason: string;
}

export interface PdfVocabularyParseResult {
  totalPages: number;
  vocabularies: ParsedVocabulary[];
  errors: VocabularyImportPageError[];
  pages: Array<{ page: number; text: string }>;
}

export interface VocabularyImportConfirmItem {
  chinese: string;
  pinyin?: string | null;
  meaning?: string | null;
  contentType: LearningItemTypeValue;
  images?: ParsedVocabularyImage[];
  source: {
    page: number;
    lines?: number[];
  };
}
