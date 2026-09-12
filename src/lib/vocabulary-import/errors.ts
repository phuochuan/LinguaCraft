export class VocabularyImportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VocabularyImportValidationError";
  }
}

export class PdfVocabularyParserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfVocabularyParserError";
  }
}

export class VocabularyRefinementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VocabularyRefinementError";
  }
}
