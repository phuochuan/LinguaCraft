#!/usr/bin/env node
import fs from "node:fs";
import {
  callDeepSeekJson,
  ensureCourseDirs,
  manifestPathForBook,
  ocrPagesPathForBook,
  parseArgs,
  readJson,
  selectedBooks,
  writeJson,
} from "./common.mjs";

function usage() {
  console.log(`Usage:
  node scripts/hsk-courses/discover-lessons.mjs --book HSK1

Options:
  --book HSK1|HSK2|HSK3|all      Book to inspect. Default: all
  --max-chars 1400               Max OCR chars per page sent to DeepSeek. Default: 1400
`);
}

function buildPrompt(book, ocrData, options) {
  const maxChars = Number(options["max-chars"] || 1400);
  const snippets = ocrData.pages
    .map((page) => `--- PAGE ${page.page} ---\n${String(page.text || "").slice(0, maxChars)}`)
    .join("\n\n");

  return `Bạn là chuyên gia số hóa giáo trình HSK.

Nhiệm vụ: đọc OCR snippets từ sách "${book.level}" và xác định ranh giới từng bài học chính trong sách.

Quy tắc:
- Chỉ tạo manifest cho các bài học chính của giáo trình, không tạo lesson cho trang bìa, mục lục, bài ôn tập phụ, phụ lục, đáp án.
- Mỗi lesson cần pageStart và pageEnd theo số PAGE marker.
- Nếu không chắc tiêu đề tiếng Việt, dùng "Bài N".
- lessonNumber phải tăng dần.
- titleChinese lấy tiêu đề tiếng Trung nếu thấy rõ, nếu không để null.
- confidence từ 0 đến 1.

Trả lời DUY NHẤT bằng JSON object hợp lệ:
{
  "course": {
    "hskLevel": "${book.level}",
    "title": "HSK 1 - Giáo trình chuẩn",
    "description": "..."
  },
  "lessons": [
    {
      "lessonNumber": 1,
      "title": "Bài 1: ...",
      "titleChinese": "...",
      "pageStart": 20,
      "pageEnd": 25,
      "confidence": 0.8
    }
  ]
}

OCR snippets:
${snippets}`;
}

async function processBook(book, options) {
  const ocrPath = ocrPagesPathForBook(book);
  if (!fs.existsSync(ocrPath)) {
    throw new Error(`Missing OCR pages file. Run: npm run hsk:course:ocr -- --book ${book.level}`);
  }

  const ocrData = readJson(ocrPath);
  const prompt = buildPrompt(book, ocrData, options);
  console.log(`[${book.level}] discovering lesson ranges from ${ocrPath}`);
  const response = await callDeepSeekJson(prompt);

  const lessons = Array.isArray(response.lessons)
    ? response.lessons
        .map((lesson) => ({
          lessonNumber: Number(lesson.lessonNumber),
          title: String(lesson.title || "").trim() || `Bài ${lesson.lessonNumber}`,
          titleChinese: lesson.titleChinese ? String(lesson.titleChinese).trim() : null,
          pages: `${Number(lesson.pageStart)}-${Number(lesson.pageEnd)}`,
          confidence: typeof lesson.confidence === "number" ? lesson.confidence : null,
        }))
        .filter((lesson) => Number.isFinite(lesson.lessonNumber) && /^\d+-\d+$/.test(lesson.pages))
    : [];

  const manifest = {
    course: {
      title: response.course?.title || `${book.level.replace("HSK", "HSK ")} - Giáo trình chuẩn`,
      description: response.course?.description || `Khóa học ${book.level.replace("HSK", "HSK ")} được seed từ giáo trình chuẩn.`,
      hskLevel: book.level,
      sourceBook: book.pdf,
    },
    lessons,
  };

  const outputPath = manifestPathForBook(book);
  writeJson(outputPath, manifest);
  console.log(`[${book.level}] wrote ${lessons.length} lessons to ${outputPath}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }

  ensureCourseDirs();
  for (const book of selectedBooks(options.book)) {
    await processBook(book, options);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
