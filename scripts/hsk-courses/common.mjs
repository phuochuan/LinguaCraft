import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dotenv from "dotenv";
import {
  BOOKS,
  ROOT_DIR,
  run,
  requireCommand,
  getPdfPageCount,
  parseArgs,
  parsePageSpec,
  writeJson,
  readJson,
  normalizeText,
  normalizeVocabularyItem,
} from "../hsk-vocabulary/common.mjs";

dotenv.config();

export {
  BOOKS,
  ROOT_DIR,
  run,
  requireCommand,
  getPdfPageCount,
  parseArgs,
  parsePageSpec,
  writeJson,
  readJson,
  normalizeText,
  normalizeVocabularyItem,
};

export const DATA_DIR = path.join(ROOT_DIR, "data", "hsk-courses");
export const OCR_DIR = path.join(DATA_DIR, "ocr");
export const GENERATED_DIR = path.join(DATA_DIR, "generated");
export const MANIFEST_DIR = path.join(DATA_DIR, "manifests");
export const TMP_DIR = path.join(DATA_DIR, "tmp");
export const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";

export function ensureCourseDirs() {
  for (const dir of [DATA_DIR, OCR_DIR, GENERATED_DIR, MANIFEST_DIR, TMP_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function selectedBooks(bookArg) {
  if (!bookArg || bookArg === "all") return Object.values(BOOKS);
  const key = String(bookArg).toUpperCase();
  if (!BOOKS[key]) throw new Error(`Unknown book: ${bookArg}`);
  return [BOOKS[key]];
}

export function stableId(...parts) {
  return crypto.createHash("md5").update(parts.join("|")).digest("hex");
}

export function renderPage(pdfPath, page, dpi) {
  const prefix = path.join(TMP_DIR, `page-${stableId(pdfPath, page, dpi)}`);
  run("pdftoppm", ["-f", String(page), "-l", String(page), "-r", String(dpi), "-png", pdfPath, prefix], {
    maxBuffer: 8 * 1024 * 1024,
  });
  const files = fs.readdirSync(TMP_DIR)
    .filter((name) => name.startsWith(path.basename(prefix)) && name.endsWith(".png"))
    .map((name) => path.join(TMP_DIR, name));
  if (files.length === 0) throw new Error(`pdftoppm did not render page ${page}`);
  return files[0];
}

export function ocrImage(imagePath, psm) {
  return run("tesseract", [imagePath, "stdout", "-l", "chi_sim+eng", "--psm", String(psm)], {
    maxBuffer: 16 * 1024 * 1024,
  });
}

export function normalizeBookKey(level) {
  const key = String(level ?? "").toUpperCase().replace(/\s+/g, "");
  if (!BOOKS[key]) throw new Error(`Unknown HSK level: ${level}`);
  return key;
}

export function reviewPathForBook(book) {
  return path.join(GENERATED_DIR, `${book.level.toLowerCase()}.lessons.review.json`);
}

export function rawPathForBook(book) {
  return path.join(GENERATED_DIR, `${book.level.toLowerCase()}.lessons.raw.json`);
}

export function ocrPagesPathForBook(book) {
  return path.join(OCR_DIR, `${book.level.toLowerCase()}.pages.json`);
}

export function manifestPathForBook(book) {
  return path.join(MANIFEST_DIR, `${book.level.toLowerCase()}.lessons.json`);
}

export async function callDeepSeekJson(prompt, { temperature = 0.1 } = {}) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("DEEPSEEK_API_KEY is not set");

  const response = await fetch(DEEPSEEK_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "deepseek-chat",
      response_format: { type: "json_object" },
      temperature,
      messages: [
        { role: "system", content: "You return strict JSON only. No markdown." },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`DeepSeek error ${response.status}: ${errorText.slice(0, 500)}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("DeepSeek response is missing content");
  return JSON.parse(content);
}

export function normalizeBlock(block, index) {
  const type = String(block?.type ?? "text").toLowerCase();
  const id = normalizeText(block?.id) || `block-${String(index + 1).padStart(2, "0")}`;
  const data = block?.data && typeof block.data === "object" ? block.data : {};

  if (type === "dialogue") {
    const lines = Array.isArray(data.lines)
      ? data.lines.map((line, lineIndex) => ({
          speaker: normalizeText(line.speaker) || (lineIndex % 2 === 0 ? "A" : "B"),
          chinese: normalizeText(line.chinese),
          pinyin: normalizeText(line.pinyin),
          vietnamese: normalizeText(line.vietnamese),
        })).filter((line) => line.chinese || line.vietnamese)
      : [];
    return { id, type: "dialogue", data: { title: normalizeText(data.title), lines } };
  }

  if (type === "grammar") {
    return {
      id,
      type: "grammar",
      data: {
        title: normalizeText(data.title),
        content: normalizeText(data.content || data.text),
        example: normalizeText(data.example),
      },
    };
  }

  if (type === "hanviet") {
    return {
      id,
      type: "hanviet",
      data: {
        main: normalizeText(data.main || data.title),
        tip: normalizeText(data.tip || data.content || data.text),
      },
    };
  }

  if (type === "image") {
    return {
      id,
      type: "image",
      data: {
        url: normalizeText(data.url),
        caption: normalizeText(data.caption),
      },
    };
  }

  return {
    id,
    type: "text",
    data: {
      content: normalizeText(data.content || data.text || block?.text),
    },
  };
}

export function normalizeLesson(rawLesson, book) {
  const lessonNumber = Number(rawLesson.lessonNumber);
  const title = normalizeText(rawLesson.title) || `Bài ${Number.isFinite(lessonNumber) ? lessonNumber : ""}`.trim();
  const sourcePages = Array.isArray(rawLesson.sourcePages)
    ? rawLesson.sourcePages.map(Number).filter(Number.isFinite)
    : [];
  const vocabulary = Array.isArray(rawLesson.vocabulary)
    ? rawLesson.vocabulary
        .map((item) => normalizeVocabularyItem(item, book.level, book.pdf))
        .filter(Boolean)
    : [];
  const rawBlocks = Array.isArray(rawLesson.content)
    ? rawLesson.content
    : Array.isArray(rawLesson.content?.blocks)
      ? rawLesson.content.blocks
      : [];
  const blocks = rawBlocks
    .map((block, index) => normalizeBlock(block, index))
    .filter((block) => {
      if (block.type === "dialogue") return block.data.lines.length > 0;
      if (block.type === "image") return Boolean(block.data.url);
      return Boolean(block.data.content || block.data.title || block.data.main || block.data.tip);
    });

  return {
    lessonNumber: Number.isFinite(lessonNumber) ? lessonNumber : null,
    title,
    titleChinese: normalizeText(rawLesson.titleChinese) || null,
    pinyin: normalizeText(rawLesson.pinyin) || null,
    durationMins: Number.isFinite(Number(rawLesson.durationMins)) ? Number(rawLesson.durationMins) : 35,
    sourceBook: book.pdf,
    sourcePages,
    content: { blocks },
    vocabulary,
    confidence: typeof rawLesson.confidence === "number" ? rawLesson.confidence : null,
  };
}

export function normalizeLessonFile(raw, book) {
  const lessons = Array.isArray(raw.lessons)
    ? raw.lessons.map((lesson) => normalizeLesson(lesson, book)).filter((lesson) => lesson.title)
    : [];
  return {
    course: {
      title: normalizeText(raw.course?.title) || `${book.level.replace("HSK", "HSK ")} - Giáo trình chuẩn`,
      description: normalizeText(raw.course?.description) || `Khóa học ${book.level.replace("HSK", "HSK ")} được seed từ giáo trình chuẩn.`,
      hskLevel: book.level,
      sourceBook: book.pdf,
    },
    lessons,
  };
}

export function validateLessonFile(file) {
  const errors = [];
  const warnings = [];
  if (!file?.course?.hskLevel) errors.push("Missing course.hskLevel");
  if (!Array.isArray(file?.lessons) || file.lessons.length === 0) errors.push("No lessons found");

  for (const [index, lesson] of (file.lessons ?? []).entries()) {
    const prefix = `lesson[${index}] ${lesson.title || ""}`.trim();
    if (!lesson.title) errors.push(`${prefix}: missing title`);
    if (!lesson.content?.blocks?.length) warnings.push(`${prefix}: no content blocks`);
    if (!lesson.vocabulary?.length) warnings.push(`${prefix}: no vocabulary`);
    for (const [vocabIndex, vocab] of (lesson.vocabulary ?? []).entries()) {
      if (!vocab.hanzi || !vocab.pinyin || !vocab.meaningVi) {
        errors.push(`${prefix}: vocabulary[${vocabIndex}] missing hanzi/pinyin/meaningVi`);
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}
