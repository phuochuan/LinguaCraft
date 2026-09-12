#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  BOOKS,
  GENERATED_DIR,
  OCR_DIR,
  ROOT_DIR,
  TMP_DIR,
  dedupeVocabulary,
  ensureDirs,
  getPdfPageCount,
  normalizeVocabularyItem,
  parseArgs,
  parsePageSpec,
  requireCommand,
  run,
  stableId,
  writeJson,
} from "./common.mjs";

const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";

function usage() {
  console.log(`Usage:
  node scripts/hsk-vocabulary/extract.mjs --book HSK1 --pages 20-30 --no-ai
  node scripts/hsk-vocabulary/extract.mjs --book all --pages all --chunk-pages 8

Options:
  --book HSK1|HSK2|HSK3|all      Book to process. Default: all
  --pages all|20-40|20,21,22      Pages to OCR. Default: all
  --dpi 180|220|300               Render DPI. Default: 220
  --psm 6|4|11                    Tesseract page segmentation mode. Default: 6
  --chunk-pages 6                 Pages per DeepSeek request. Default: 6
  --no-ai                         Only OCR, do not call DeepSeek
  --keep-images                   Keep rendered page PNG files in data/hsk-vocabulary/tmp
`);
}

function selectedBooks(bookArg) {
  if (!bookArg || bookArg === "all") return Object.values(BOOKS);
  const key = String(bookArg).toUpperCase();
  if (!BOOKS[key]) throw new Error(`Unknown book: ${bookArg}`);
  return [BOOKS[key]];
}

function renderPage(pdfPath, page, dpi) {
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

function ocrImage(imagePath, psm) {
  return run("tesseract", [imagePath, "stdout", "-l", "chi_sim+eng", "--psm", String(psm)], {
    maxBuffer: 16 * 1024 * 1024,
  });
}

function chunkPages(pages, chunkSize) {
  const chunks = [];
  for (let i = 0; i < pages.length; i += chunkSize) {
    chunks.push(pages.slice(i, i + chunkSize));
  }
  return chunks;
}

function buildPrompt(book, pageTexts) {
  const body = pageTexts
    .map((page) => `--- PAGE ${page.page} ---\n${page.text}`)
    .join("\n\n");

  return `Bạn là chuyên gia biên soạn dữ liệu từ vựng HSK cho học sinh Việt Nam.

Nhiệm vụ: đọc OCR text từ sách "${book.level}" và trích xuất CHỈ các mục từ vựng mới trong bài học.

Quy tắc:
- Chỉ lấy từ/cụm từ tiếng Trung có chữ Hán rõ ràng từ phần "Từ mới", "生词", "词语", hoặc bảng từ vựng.
- Bỏ qua: bài khóa nguyên câu dài, ngữ pháp, bài tập, tiêu đề, số trang, lời dịch hội thoại nếu không phải mục từ vựng.
- Nếu OCR bị lỗi dấu pinyin/tiếng Việt, hãy sửa hợp lý theo kiến thức HSK chuẩn.
- meaningVi phải là nghĩa tiếng Việt ngắn, tự nhiên.
- hanViet là âm Hán Việt nếu biết; nếu không chắc thì để "".
- wordType dùng tiếng Việt ngắn: "danh từ", "động từ", "tính từ", "đại từ", "lượng từ", "phó từ", "giới từ", "liên từ", "trợ từ", hoặc "".
- sourcePage lấy từ page marker gần nhất.
- confidence từ 0 đến 1, giảm nếu OCR mờ/không chắc.

Trả lời DUY NHẤT bằng JSON object hợp lệ:
{
  "items": [
    {
      "hanzi": "谢谢",
      "pinyin": "xièxie",
      "hanViet": "",
      "meaningVi": "cảm ơn",
      "exampleSentence": null,
      "examplePinyin": null,
      "exampleVi": null,
      "hskLevel": "${book.level}",
      "wordType": "động từ",
      "sourceBook": "${book.pdf}",
      "sourcePage": 20,
      "confidence": 0.9
    }
  ]
}

OCR text:
${body}`;
}

async function callDeepSeek(prompt) {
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
      temperature: 0.1,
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

async function processBook(book, options) {
  const pdfPath = path.join(ROOT_DIR, book.pdf);
  if (!fs.existsSync(pdfPath)) throw new Error(`Missing PDF: ${pdfPath}`);

  const totalPages = getPdfPageCount(pdfPath);
  const pages = parsePageSpec(options.pages || "all", totalPages);
  if (pages.length === 0) throw new Error(`No pages selected for ${book.level}`);

  const dpi = Number(options.dpi || 220);
  const psm = Number(options.psm || 6);
  const ocrOutputPath = path.join(OCR_DIR, book.ocr);
  const pageTexts = [];

  console.log(`[${book.level}] OCR ${pages.length}/${totalPages} pages from ${book.pdf}`);

  for (const page of pages) {
    const imagePath = renderPage(pdfPath, page, dpi);
    const text = ocrImage(imagePath, psm).trim();
    pageTexts.push({ page, text });
    console.log(`[${book.level}] page ${page}: ${text.length} chars`);
    if (!options["keep-images"]) fs.rmSync(imagePath, { force: true });
  }

  fs.writeFileSync(
    ocrOutputPath,
    pageTexts.map((page) => `--- PAGE ${page.page} ---\n${page.text}`).join("\n\n"),
    "utf8",
  );

  if (options["no-ai"]) {
    console.log(`[${book.level}] wrote OCR only: ${ocrOutputPath}`);
    return;
  }

  const chunkSize = Number(options["chunk-pages"] || 6);
  const chunks = chunkPages(pageTexts, chunkSize);
  const rawOutputs = [];
  const normalizedItems = [];

  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index];
    const prompt = buildPrompt(book, chunk);
    console.log(`[${book.level}] DeepSeek chunk ${index + 1}/${chunks.length} pages ${chunk[0].page}-${chunk[chunk.length - 1].page}`);
    const response = await callDeepSeek(prompt);
    rawOutputs.push({ chunk: index + 1, pages: chunk.map((page) => page.page), response });

    const items = Array.isArray(response.items) ? response.items : [];
    for (const item of items) {
      const normalized = normalizeVocabularyItem(item, book.level, book.pdf);
      if (normalized) normalizedItems.push(normalized);
    }

    await delay(500);
  }

  const finalItems = dedupeVocabulary(normalizedItems);
  const rawPath = path.join(GENERATED_DIR, book.raw);
  const reviewPath = path.join(GENERATED_DIR, book.review);
  writeJson(rawPath, rawOutputs);
  writeJson(reviewPath, finalItems);
  console.log(`[${book.level}] wrote ${finalItems.length} review items: ${reviewPath}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }

  ensureDirs();
  requireCommand("pdfinfo");
  requireCommand("pdftoppm");
  requireCommand("tesseract");

  for (const book of selectedBooks(options.book)) {
    await processBook(book, options);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
