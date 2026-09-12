import {
  MAX_IMAGES_PER_VOCABULARY,
  MAX_IMPORT_VOCABULARIES,
  MAX_VOCABULARY_PDF_SIZE_BYTES,
  LEARNING_ITEM_TYPES,
  type ParsedVocabularyImage,
  type VocabularyImportConfirmItem,
} from "./types";
import { VocabularyImportValidationError } from "./errors";

const PDF_SIGNATURE = Buffer.from("%PDF-");
const CHINESE_CHARACTER = /[\u3400-\u4DBF\u4E00-\u9FFF]/u;
const PNG_DATA_URL = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/u;

export function validatePdfUpload(file: File): void {
  if (!file.name.toLocaleLowerCase().endsWith(".pdf")) {
    throw new VocabularyImportValidationError("Chỉ hỗ trợ file PDF");
  }
  if (file.type !== "application/pdf") {
    throw new VocabularyImportValidationError("MIME type của file phải là application/pdf");
  }
  if (file.size === 0) {
    throw new VocabularyImportValidationError("File PDF rỗng");
  }
  if (file.size > MAX_VOCABULARY_PDF_SIZE_BYTES) {
    throw new VocabularyImportValidationError("File PDF quá lớn. Giới hạn: 20 MB");
  }
}

export function validatePdfBuffer(buffer: Buffer): void {
  if (buffer.length < PDF_SIGNATURE.length || !buffer.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE)) {
    throw new VocabularyImportValidationError("Nội dung file không phải PDF hợp lệ");
  }
}

function validateImage(image: unknown, page: number): ParsedVocabularyImage {
  if (!image || typeof image !== "object") {
    throw new VocabularyImportValidationError(`Page ${page}: dữ liệu ảnh không hợp lệ`);
  }
  const candidate = image as Partial<ParsedVocabularyImage>;
  const match = typeof candidate.dataUrl === "string" ? PNG_DATA_URL.exec(candidate.dataUrl) : null;
  if (!match) {
    throw new VocabularyImportValidationError(`Page ${page}: ảnh preview không hợp lệ`);
  }
  const byteLength = Buffer.byteLength(match[1], "base64");
  if (byteLength === 0 || byteLength > 3 * 1024 * 1024) {
    throw new VocabularyImportValidationError(`Page ${page}: ảnh phải nhỏ hơn 3 MB`);
  }

  return {
    id: typeof candidate.id === "string" ? candidate.id.slice(0, 64) : "image",
    dataUrl: candidate.dataUrl!,
    width: Number.isFinite(candidate.width) ? Math.max(0, Number(candidate.width)) : 0,
    height: Number.isFinite(candidate.height) ? Math.max(0, Number(candidate.height)) : 0,
    x: typeof candidate.x === "number" && Number.isFinite(candidate.x) ? candidate.x : null,
    y: typeof candidate.y === "number" && Number.isFinite(candidate.y) ? candidate.y : null,
    page,
  };
}

export function validateConfirmItems(value: unknown): VocabularyImportConfirmItem[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new VocabularyImportValidationError("Không có từ vựng để import");
  }
  if (value.length > MAX_IMPORT_VOCABULARIES) {
    throw new VocabularyImportValidationError(`Mỗi lần chỉ được import tối đa ${MAX_IMPORT_VOCABULARIES} từ`);
  }

  let totalImageBytes = 0;
  return value.map((raw, index) => {
    if (!raw || typeof raw !== "object") {
      throw new VocabularyImportValidationError(`Dòng ${index + 1}: dữ liệu không hợp lệ`);
    }
    const item = raw as Partial<VocabularyImportConfirmItem>;
    const chinese = typeof item.chinese === "string" ? item.chinese.trim() : "";
    const page = Number(item.source?.page);
    if (!chinese || chinese.length > 512 || !CHINESE_CHARACTER.test(chinese)) {
      throw new VocabularyImportValidationError(`Dòng ${index + 1}: Chinese không hợp lệ`);
    }
    if (!Number.isInteger(page) || page < 1) {
      throw new VocabularyImportValidationError(`Dòng ${index + 1}: source page không hợp lệ`);
    }

    const contentType = LEARNING_ITEM_TYPES.includes(item.contentType as typeof LEARNING_ITEM_TYPES[number])
      ? item.contentType as typeof LEARNING_ITEM_TYPES[number]
      : "WORD";
    const pinyin = typeof item.pinyin === "string" ? item.pinyin.trim().slice(0, 1000) : null;
    const meaning = typeof item.meaning === "string" ? item.meaning.trim().slice(0, 2000) : null;
    const rawImages = Array.isArray(item.images) ? item.images : [];
    if (rawImages.length > MAX_IMAGES_PER_VOCABULARY) {
      throw new VocabularyImportValidationError(`Page ${page}: tối đa ${MAX_IMAGES_PER_VOCABULARY} ảnh mỗi từ`);
    }

    const images = rawImages.map((image) => validateImage(image, page));
    totalImageBytes += images.reduce((total, image) => {
      const encoded = image.dataUrl.split(",", 2)[1] ?? "";
      return total + Buffer.byteLength(encoded, "base64");
    }, 0);
    if (totalImageBytes > 12 * 1024 * 1024) {
      throw new VocabularyImportValidationError("Tổng dung lượng ảnh import vượt quá 12 MB");
    }

    return {
      chinese,
      pinyin: pinyin || null,
      meaning: meaning || null,
      contentType,
      images,
      source: {
        page,
        lines: Array.isArray(item.source?.lines)
          ? [...new Set(item.source.lines.filter((line) => Number.isInteger(line) && line > 0))].slice(0, 100)
          : [],
      },
    };
  });
}
