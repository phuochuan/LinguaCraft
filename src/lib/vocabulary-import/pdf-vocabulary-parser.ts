import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { PDFParse, type EmbeddedImage } from "pdf-parse";
import { PdfVocabularyParserError } from "./errors";
import type {
  ParsedVocabulary,
  ParsedVocabularyImage,
  PdfVocabularyParseResult,
  VocabularyImportPageError,
} from "./types";

// Next bundles pdfjs into .next/server/chunks, where its default relative
// "./pdf.worker.mjs" no longer points to the installed worker module.
PDFParse.setWorker(pathToFileURL(
  resolve(process.cwd(), "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"),
).href);

const CHINESE_CHARACTER = /[\u3400-\u4DBF\u4E00-\u9FFF]/u;
const CHINESE_TEXT = /^[\s\u3400-\u4DBF\u4E00-\u9FFF，。！？、；：·（）()《》〈〉“”'"—–…+＝=_/\[\]-]+$/u;
const PINYIN_LETTERS = /^[a-züvāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ]+$/iu;
const PINYIN_EXCLUSIVE_TONE = /[āǎēěīǐōǒūǔǖǘǚǜü]/iu;
const VIETNAMESE_SPECIFIC = /[ăâđêôơưĂÂĐÊÔƠƯảãạẻẽẹỉĩịỏõọủũụỷỹỵ]/u;
const DECORATIVE_TEXT = [
  /^new\s+words?$/iu,
  /^vocabular(?:y|ies)$/iu,
  /^từ\s+vựng$/iu,
  /^page\s+\d+$/iu,
  /^\d+$/u,
];

const PINYIN_FINALS = new Set([
  "a", "o", "e", "ai", "ei", "ao", "ou", "an", "en", "ang", "eng", "ong",
  "i", "ia", "ie", "iao", "iu", "ian", "in", "iang", "ing", "iong",
  "u", "ua", "uo", "uai", "ui", "uan", "un", "uang", "ueng",
  "v", "ve", "van", "vn", "ue", "er", "m", "n", "ng",
]);
const PINYIN_INITIALS = ["zh", "ch", "sh", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "r", "z", "c", "s", "y", "w"];

interface ClassifiedBlock {
  text: string;
  kind: "chinese" | "pinyin" | "meaning";
  position: number;
  line: number;
}

interface RawImage {
  page: number;
  hash: string;
  image: EmbeddedImage;
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\u00a0/gu, " ").replace(/\s+/gu, " ").trim();
}

function stripPinyinTone(value: string): string {
  return value
    .toLocaleLowerCase("vi")
    .replace(/ü/gu, "v")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "");
}

function isPinyinSyllable(value: string): boolean {
  const clean = value.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
  if (!clean || !PINYIN_LETTERS.test(clean) || VIETNAMESE_SPECIFIC.test(clean)) return false;

  const normalized = stripPinyinTone(clean);
  if (PINYIN_FINALS.has(normalized)) return true;

  for (const initial of PINYIN_INITIALS) {
    if (normalized.startsWith(initial) && PINYIN_FINALS.has(normalized.slice(initial.length))) {
      return true;
    }
  }
  return false;
}

export function isPinyinText(value: string): boolean {
  const text = normalizeWhitespace(value);
  if (!text || CHINESE_CHARACTER.test(text) || VIETNAMESE_SPECIFIC.test(text)) return false;
  if (/^[A-ZÀ-Ỹ]/u.test(text) && !PINYIN_EXCLUSIVE_TONE.test(text)) return false;

  const words = text.split(/[\s'’-]+/u).filter(Boolean);
  return words.length > 0 && words.length <= 80 && words.every(isPinyinSyllable);
}

function inferContentType(chinese: string, pinyin: string | null): ParsedVocabulary["contentType"] {
  const hanziCount = [...chinese].filter((character) => CHINESE_CHARACTER.test(character)).length;
  const pinyinSyllables = pinyin?.split(/[\s'’-]+/u).filter(Boolean).length ?? 0;
  if (/[+＝=_/]|…{2,}|……|\[[^\]]*\]/u.test(chinese)) return "GRAMMAR";
  if (/[。！？；]$/u.test(chinese) || hanziCount > 8 || pinyinSyllables > 8) return "SENTENCE";
  if (hanziCount > 4) return "PHRASE";
  return "WORD";
}

function isChineseText(value: string): boolean {
  const text = normalizeWhitespace(value);
  return CHINESE_CHARACTER.test(text) && CHINESE_TEXT.test(text);
}

function isDecorativeText(value: string): boolean {
  const text = normalizeWhitespace(value);
  return !text || DECORATIVE_TEXT.some((pattern) => pattern.test(text));
}

function splitMeaningAndPinyin(value: string): string[] {
  const text = normalizeWhitespace(value.replace(/\t/gu, " "));
  if (!text || isChineseText(text) || isPinyinText(text)) return [text];

  const words = text.split(" ");
  let suffixStart = words.length;
  while (suffixStart > 0 && isPinyinSyllable(words[suffixStart - 1])) suffixStart--;

  const suffix = words.slice(suffixStart).join(" ");
  const prefix = words.slice(0, suffixStart).join(" ");
  if (prefix && suffix && isPinyinText(suffix) && PINYIN_EXCLUSIVE_TONE.test(suffix)) {
    return [prefix, suffix];
  }
  return [text];
}

function classifyPageText(text: string): ClassifiedBlock[] {
  const classified: ClassifiedBlock[] = [];
  let position = 0;

  for (const [lineIndex, rawLine] of text.split(/\r?\n/gu).entries()) {
    for (const part of splitMeaningAndPinyin(rawLine)) {
      const normalized = normalizeWhitespace(part);
      if (isDecorativeText(normalized)) {
        position += 1;
        continue;
      }

      const kind = CHINESE_CHARACTER.test(normalized)
        ? "chinese"
        : isPinyinText(normalized)
          ? "pinyin"
          : "meaning";
      classified.push({ text: normalized, kind, position, line: lineIndex + 1 });
      position += 1;
    }
  }
  return classified;
}

function closestBlock(
  target: ClassifiedBlock,
  candidates: ClassifiedBlock[],
  used: Set<ClassifiedBlock>,
): ClassifiedBlock | null {
  return candidates
    .filter((candidate) => !used.has(candidate))
    .sort((a, b) => {
      const distance = Math.abs(a.position - target.position) - Math.abs(b.position - target.position);
      if (distance !== 0) return distance;
      return a.position < target.position ? -1 : 1;
    })[0] ?? null;
}

function groupMeaningBlocks(blocks: ClassifiedBlock[]): ClassifiedBlock[] {
  const groups: ClassifiedBlock[] = [];
  for (const block of blocks) {
    const previous = groups.at(-1);
    if (previous && block.position - previous.position <= 1.5) {
      previous.text = normalizeWhitespace(`${previous.text} ${block.text}`);
      previous.position = (previous.position + block.position) / 2;
    } else {
      groups.push({ ...block });
    }
  }
  return groups;
}

export function parseVocabularyPage(
  text: string,
  page: number,
  images: ParsedVocabularyImage[] = [],
): { vocabularies: ParsedVocabulary[]; error: VocabularyImportPageError | null } {
  const blocks = classifyPageText(text);
  const chineseBlocks = blocks.filter((block) => block.kind === "chinese");
  if (chineseBlocks.length === 0) {
    return {
      vocabularies: [],
      error: {
        page,
        reason: text.trim()
          ? "Unable to detect Chinese vocabulary"
          : "Page has no selectable text layer; OCR is not enabled",
      },
    };
  }

  const pinyinBlocks = blocks.filter((block) => block.kind === "pinyin");
  const meaningGroups = groupMeaningBlocks(blocks.filter((block) => block.kind === "meaning"));
  const usedPinyin = new Set<ClassifiedBlock>();
  const meaningByChinese = new Map<ClassifiedBlock, string[]>();

  for (const meaning of meaningGroups) {
    const chinese = [...chineseBlocks].sort(
      (a, b) => Math.abs(a.position - meaning.position) - Math.abs(b.position - meaning.position),
    )[0];
    if (chinese) {
      const current = meaningByChinese.get(chinese) ?? [];
      current.push(meaning.text);
      meaningByChinese.set(chinese, current);
    }
  }

  const vocabularies = chineseBlocks.map((chinese, index): ParsedVocabulary => {
    const pinyin = closestBlock(chinese, pinyinBlocks, usedPinyin);
    if (pinyin) usedPinyin.add(pinyin);
    const meaning = meaningByChinese.get(chinese)?.join(" ") ?? null;
    const confidence = Math.min(1, 0.55 + (pinyin ? 0.2 : 0) + (meaning ? 0.2 : 0) + (index === 0 ? 0.05 : 0));

    return {
      chinese: chinese.text.replace(/\s+/gu, ""),
      pinyin: pinyin?.text ?? null,
      meaning,
      contentType: inferContentType(chinese.text, pinyin?.text ?? null),
      images: index === 0 ? images : [],
      source: { page, lines: [chinese.line] },
      confidence,
    };
  });

  return { vocabularies, error: null };
}

function toRawImages(pages: Array<{ pageNumber: number; images: EmbeddedImage[] }>): RawImage[] {
  return pages.flatMap(({ pageNumber, images }) => images.map((image) => {
    const data = Buffer.from(image.data);
    return {
      page: pageNumber,
      image,
      hash: createHash("sha256").update(data).digest("hex"),
    };
  }));
}

function normalizeImagesByPage(rawImages: RawImage[], totalPages: number): Map<number, ParsedVocabularyImage[]> {
  const pageCountByHash = new Map<string, Set<number>>();
  for (const raw of rawImages) {
    const pages = pageCountByHash.get(raw.hash) ?? new Set<number>();
    pages.add(raw.page);
    pageCountByHash.set(raw.hash, pages);
  }

  const repeatedPageThreshold = Math.max(2, Math.ceil(totalPages * 0.5));
  const result = new Map<number, ParsedVocabularyImage[]>();
  let totalImageBytes = 0;

  for (const raw of rawImages) {
    if ((pageCountByHash.get(raw.hash)?.size ?? 0) >= repeatedPageThreshold) continue;
    const data = Buffer.from(raw.image.data);
    if (data.length === 0 || data.length > 3 * 1024 * 1024 || totalImageBytes + data.length > 12 * 1024 * 1024) continue;

    const pageImages = result.get(raw.page) ?? [];
    if (pageImages.length >= 6 || pageImages.some((image) => image.id === raw.hash.slice(0, 16))) continue;

    totalImageBytes += data.length;
    pageImages.push({
      id: raw.hash.slice(0, 16),
      dataUrl: `data:image/png;base64,${data.toString("base64")}`,
      width: raw.image.width,
      height: raw.image.height,
      x: null,
      y: null,
      page: raw.page,
    });
    result.set(raw.page, pageImages);
  }
  return result;
}

export async function parsePdfVocabulary(buffer: Buffer): Promise<PdfVocabularyParseResult> {
  const parser = new PDFParse({ data: buffer });
  try {
    const textResult = await parser.getText({ pageJoiner: "", cellSeparator: "\t" });
    const imageResult = await parser.getImage({
      imageThreshold: 100,
      imageDataUrl: false,
      imageBuffer: true,
    });
    const imagesByPage = normalizeImagesByPage(toRawImages(imageResult.pages), textResult.total);
    const errors: VocabularyImportPageError[] = [];
    const vocabularies: ParsedVocabulary[] = [];

    for (const page of textResult.pages) {
      const parsed = parseVocabularyPage(page.text, page.num, imagesByPage.get(page.num) ?? []);
      if (parsed.error) errors.push(parsed.error);
      vocabularies.push(...parsed.vocabularies);
    }

    return {
      totalPages: textResult.total,
      vocabularies,
      errors,
      pages: textResult.pages.map((page) => ({ page: page.num, text: page.text })),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown PDF parser error";
    throw new PdfVocabularyParserError(`Không thể phân tích PDF: ${message}`);
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}
