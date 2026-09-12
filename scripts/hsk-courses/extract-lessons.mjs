#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  ROOT_DIR,
  callDeepSeekJson,
  ensureCourseDirs,
  getPdfPageCount,
  manifestPathForBook,
  normalizeLessonFile,
  ocrImage,
  parseArgs,
  parsePageSpec,
  rawPathForBook,
  renderPage,
  requireCommand,
  reviewPathForBook,
  selectedBooks,
  validateLessonFile,
  writeJson,
  readJson,
} from "./common.mjs";

function usage() {
  console.log(`Usage:
  node scripts/hsk-courses/extract-lessons.mjs --book HSK1 --manifest data/hsk-courses/manifests/hsk1.lessons.json --no-ai
  node scripts/hsk-courses/extract-lessons.mjs --book HSK1 --lesson 1,2
  node scripts/hsk-courses/extract-lessons.mjs --book all

Options:
  --book HSK1|HSK2|HSK3|all      Book to process. Default: all
  --manifest path/to/file.json    Lesson page ranges. Default: data/hsk-courses/manifests/{book}.lessons.json
  --lesson all|1|1,2,3            Lesson numbers to process. Default: all
  --dpi 180|220|300               Render DPI. Default: 220
  --psm 6|4|11                    Tesseract page segmentation mode. Default: 6
  --no-ai                         Only OCR lesson ranges, do not call DeepSeek
  --keep-images                   Keep rendered page PNG files
`);
}

function selectedLessons(lessons, lessonArg) {
  if (!lessonArg || lessonArg === "all") return lessons;
  const wanted = new Set(String(lessonArg).split(",").map((value) => Number(value.trim())));
  return lessons.filter((lesson) => wanted.has(Number(lesson.lessonNumber)));
}

function buildPrompt(book, manifestLesson, pageTexts) {
  const ocrText = pageTexts
    .map((page) => `--- PAGE ${page.page} ---\n${page.text}`)
    .join("\n\n");

  return `Bạn là chuyên gia biên soạn khóa học HSK cho học sinh Việt Nam.

Nhiệm vụ: đọc OCR text từ một bài trong sách "${book.level}" và trích xuất dữ liệu lesson để import vào app học tiếng Trung.

Thông tin bài:
- lessonNumber: ${manifestLesson.lessonNumber}
- title gợi ý: ${manifestLesson.title || ""}
- titleChinese gợi ý: ${manifestLesson.titleChinese || ""}
- sourceBook: ${book.pdf}
- sourcePages: ${pageTexts.map((page) => page.page).join(", ")}

Quy tắc nội dung:
- Chỉ dùng thông tin có trong OCR text hoặc suy luận sửa lỗi OCR rất gần với nội dung HSK chuẩn.
- Không bịa thêm hội thoại/ngữ pháp/từ vựng ngoài bài.
- Giữ lesson ở mức học sinh Việt Nam dễ học: hội thoại, ghi chú nghĩa, ngữ pháp chính, từ mới.
- content chỉ dùng các block type: "text", "dialogue", "grammar", "hanviet".
- Dialogue lines cần speaker, chinese, pinyin nếu thấy/sửa được, vietnamese.
- Vocabulary chỉ lấy từ mới chính của bài, không lấy mọi chữ trong bài tập phát âm.
- meaningVi phải ngắn và tự nhiên.
- wordType dùng tiếng Việt ngắn: "danh từ", "động từ", "tính từ", "đại từ", "lượng từ", "phó từ", "giới từ", "liên từ", "trợ từ", hoặc null.
- confidence từ 0 đến 1, giảm nếu OCR mờ hoặc thiếu thông tin.

Trả lời DUY NHẤT bằng JSON object hợp lệ:
{
  "lesson": {
    "lessonNumber": ${manifestLesson.lessonNumber},
    "title": "Bài ${manifestLesson.lessonNumber}: ...",
    "titleChinese": null,
    "pinyin": null,
    "durationMins": 35,
    "sourcePages": [1, 2],
    "content": [
      {
        "type": "dialogue",
        "data": {
          "title": "Hội thoại 1",
          "lines": [
            { "speaker": "A", "chinese": "谢谢你。", "pinyin": "Xièxie nǐ.", "vietnamese": "Cảm ơn bạn." }
          ]
        }
      },
      {
        "type": "grammar",
        "data": { "title": "不客气", "content": "Dùng để đáp lại lời cảm ơn.", "example": "A: 谢谢你。B: 不客气。" }
      },
      {
        "type": "hanviet",
        "data": { "main": "谢谢", "tip": "Dùng khi nói cảm ơn." }
      }
    ],
    "vocabulary": [
      {
        "hanzi": "谢谢",
        "pinyin": "xièxie",
        "hanViet": "",
        "meaningVi": "cảm ơn",
        "exampleSentence": "谢谢你。",
        "examplePinyin": "Xièxie nǐ.",
        "exampleVi": "Cảm ơn bạn.",
        "hskLevel": "${book.level}",
        "wordType": "động từ",
        "sourceBook": "${book.pdf}",
        "sourcePage": 20,
        "confidence": 0.9
      }
    ],
    "confidence": 0.8
  }
}

OCR text:
${ocrText}`;
}

function loadManifest(book, options) {
  const manifestPath = options.manifest ? path.resolve(ROOT_DIR, String(options.manifest)) : manifestPathForBook(book);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing manifest: ${manifestPath}. Run hsk:course:discover or create it manually.`);
  }
  const manifest = readJson(manifestPath);
  if (!Array.isArray(manifest.lessons) || manifest.lessons.length === 0) {
    throw new Error(`Manifest has no lessons: ${manifestPath}`);
  }
  return { manifestPath, manifest };
}

function ocrLesson(book, manifestLesson, options) {
  const pdfPath = path.join(ROOT_DIR, book.pdf);
  const totalPages = getPdfPageCount(pdfPath);
  const pages = parsePageSpec(manifestLesson.pages, totalPages);
  const dpi = Number(options.dpi || 220);
  const psm = Number(options.psm || 6);
  const pageTexts = [];

  for (const page of pages) {
    const imagePath = renderPage(pdfPath, page, dpi);
    const text = ocrImage(imagePath, psm).trim();
    pageTexts.push({ page, text });
    console.log(`[${book.level}] lesson ${manifestLesson.lessonNumber} page ${page}: ${text.length} chars`);
    if (!options["keep-images"]) fs.rmSync(imagePath, { force: true });
  }

  return pageTexts;
}

async function processBook(book, options) {
  const { manifest } = loadManifest(book, options);
  const lessons = selectedLessons(manifest.lessons, options.lesson);
  if (lessons.length === 0) throw new Error(`No lessons selected for ${book.level}`);

  const rawOutputs = [];
  const reviewLessons = [];

  for (const manifestLesson of lessons) {
    console.log(`[${book.level}] OCR lesson ${manifestLesson.lessonNumber}: ${manifestLesson.pages}`);
    const pageTexts = ocrLesson(book, manifestLesson, options);

    if (options["no-ai"]) {
      rawOutputs.push({ manifestLesson, pageTexts });
      continue;
    }

    const prompt = buildPrompt(book, manifestLesson, pageTexts);
    console.log(`[${book.level}] DeepSeek lesson ${manifestLesson.lessonNumber}`);
    const response = await callDeepSeekJson(prompt);
    rawOutputs.push({ manifestLesson, pageTexts, response });

    const normalized = normalizeLessonFile(
      {
        course: manifest.course,
        lessons: [response.lesson],
      },
      book
    );
    if (normalized.lessons[0]) reviewLessons.push(normalized.lessons[0]);

    await delay(500);
  }

  const rawPath = rawPathForBook(book);
  writeJson(rawPath, rawOutputs);
  console.log(`[${book.level}] wrote raw output: ${rawPath}`);

  if (options["no-ai"]) return;

  const reviewFile = normalizeLessonFile(
    {
      course: manifest.course,
      lessons: reviewLessons,
    },
    book
  );
  const validation = validateLessonFile(reviewFile);
  const reviewPath = reviewPathForBook(book);
  writeJson(reviewPath, reviewFile);
  console.log(`[${book.level}] wrote ${reviewFile.lessons.length} lessons: ${reviewPath}`);
  console.log(`[${book.level}] validation: ${validation.ok ? "ok" : "failed"}, warnings=${validation.warnings.length}, errors=${validation.errors.length}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }

  ensureCourseDirs();
  requireCommand("pdfinfo");
  requireCommand("pdftoppm");
  requireCommand("tesseract");

  for (const book of selectedBooks(options.book)) {
    await processBook(book, options);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
