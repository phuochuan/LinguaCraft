import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { PDFParse, type EmbeddedImage } from "pdf-parse";
import type { ExamPdfStructure } from "./contracts";

PDFParse.setWorker(pathToFileURL(
  resolve(process.cwd(), "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"),
).href);

const QUESTION = /^\s*(\d{1,3})\s*[.．、)]\s*(.*)$/u;
const OPTION = /^\s*([A-DＡ-Ｄ])\s*[.．、)]\s*(.*)$/iu;
const SECTION = /^(听力|聽力|listening|阅读|閱讀|reading|书写|書寫|writing)(?:\s|$)/iu;
const PART = /^(第\s*[一二三四五六七八九十0-9]+\s*部分|part\s*[一二三四五六七八九十0-9]+)/iu;
const INSTRUCTION = /^(请|請|第\s*[一二三四五六七八九十0-9]+\s*到|choose|read|listen)/iu;

function normalizeLine(value: string): string {
  return value.replace(/\u00a0/gu, " ").replace(/\s+/gu, " ").trim();
}

function asciiOptionKey(value: string): string {
  const fullWidth = "ＡＢＣＤ";
  const index = fullWidth.indexOf(value.toUpperCase());
  return index >= 0 ? "ABCD"[index] : value.toUpperCase();
}

export type ExtractedExamPdfImage = {
  id: string;
  page: number;
  order: number;
  width: number;
  height: number;
  checksum: string;
  data: Buffer;
};

export type ParsedExamPdf = {
  structure: ExamPdfStructure;
  images: ExtractedExamPdfImage[];
};

function extractUsefulImages(
  pages: Array<{ pageNumber: number; images: EmbeddedImage[] }>,
  totalPages: number,
): ExtractedExamPdfImage[] {
  const raw = pages.flatMap(({ pageNumber, images }) => images.map((image, order) => {
    const data = Buffer.from(image.data);
    return {
      page: pageNumber,
      order,
      width: image.width,
      height: image.height,
      checksum: createHash("sha256").update(data).digest("hex"),
      data,
    };
  }));
  const pagesByChecksum = new Map<string, Set<number>>();
  for (const image of raw) {
    const pagesWithImage = pagesByChecksum.get(image.checksum) ?? new Set<number>();
    pagesWithImage.add(image.page);
    pagesByChecksum.set(image.checksum, pagesWithImage);
  }

  const decorativeThreshold = Math.max(2, Math.ceil(totalPages * 0.5));
  const kept: ExtractedExamPdfImage[] = [];
  let totalBytes = 0;
  for (const image of raw) {
    if ((pagesByChecksum.get(image.checksum)?.size ?? 0) >= decorativeThreshold) continue;
    if (image.data.length === 0 || image.data.length > 5 * 1024 * 1024) continue;
    if (totalBytes + image.data.length > 50 * 1024 * 1024) continue;
    if (kept.filter((item) => item.page === image.page).length >= 24) continue;
    const id = `pdf-img-p${image.page}-${image.order + 1}-${image.checksum.slice(0, 16)}`;
    if (kept.some((item) => item.id === id)) continue;
    totalBytes += image.data.length;
    kept.push({ ...image, id });
  }
  return kept;
}

export async function parseExamPdfWithImages(pdf: Buffer): Promise<ParsedExamPdf> {
  if (pdf.length < 5 || pdf.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new Error("INVALID_PDF: File không có PDF signature hợp lệ");
  }

  const parser = new PDFParse({ data: pdf });
  try {
    const result = await parser.getText({ pageJoiner: "", cellSeparator: "\t" });
    const selectableText = result.pages.reduce((total, page) => total + page.text.trim().length, 0);
    if (selectableText < 20) {
      throw new Error("PDF_OCR_REQUIRED: PDF không có text layer đủ để import; OCR chưa được bật");
    }

    const imageResult = await parser.getImage({
      imageThreshold: 80,
      imageDataUrl: false,
      imageBuffer: true,
    });
    const images = extractUsefulImages(imageResult.pages, result.total);
    const imagesByPage = new Map<number, ExtractedExamPdfImage[]>();
    for (const image of images) {
      const pageImages = imagesByPage.get(image.page) ?? [];
      pageImages.push(image);
      imagesByPage.set(image.page, pageImages);
    }

    const warnings: string[] = [];
    const pages = result.pages.map((page) => {
      let currentQuestion: number | null = null;
      const blocks = page.text.split(/\r?\n/gu).flatMap((rawLine, lineIndex) => {
        const text = normalizeLine(rawLine);
        if (!text) return [];
        const question = QUESTION.exec(text);
        const option = OPTION.exec(text);
        let kind: "SECTION" | "PART" | "INSTRUCTION" | "QUESTION" | "OPTION" | "ANSWER" | "TEXT" = "TEXT";
        let questionNumber: number | null = null;
        let optionKey: string | null = null;
        if (SECTION.test(text)) kind = "SECTION";
        else if (PART.test(text)) kind = "PART";
        else if (question) {
          kind = "QUESTION";
          currentQuestion = Number(question[1]);
          questionNumber = currentQuestion;
        } else if (option) {
          kind = "OPTION";
          questionNumber = currentQuestion;
          optionKey = asciiOptionKey(option[1]);
        } else if (INSTRUCTION.test(text)) kind = "INSTRUCTION";
        return [{
          id: `pdf-p${page.num}-b${lineIndex + 1}`,
          kind,
          text,
          order: lineIndex,
          questionNumber,
          optionKey,
          lines: [lineIndex + 1],
        }];
      });
      if (!blocks.some((block) => block.kind === "QUESTION")) {
        warnings.push(`Trang ${page.num}: không nhận diện được câu hỏi có đánh số`);
      }
      return {
        page: page.num,
        text: page.text,
        images: (imagesByPage.get(page.num) ?? []).map(({ id, page: imagePage, order, width, height, checksum }) => ({
          id,
          page: imagePage,
          order,
          width,
          height,
          checksum,
          assetId: null,
        })),
        blocks,
      };
    });

    return {
      structure: { schemaVersion: 1, imageExtractionVersion: 1, totalPages: result.total, pages, warnings },
      images,
    };
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

export async function parseExamPdf(pdf: Buffer): Promise<ExamPdfStructure> {
  return (await parseExamPdfWithImages(pdf)).structure;
}
