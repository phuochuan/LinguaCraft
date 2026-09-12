#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  ROOT_DIR,
  ensureCourseDirs,
  getPdfPageCount,
  ocrImage,
  ocrPagesPathForBook,
  parseArgs,
  parsePageSpec,
  renderPage,
  requireCommand,
  selectedBooks,
  writeJson,
} from "./common.mjs";

function usage() {
  console.log(`Usage:
  node scripts/hsk-courses/ocr-pages.mjs --book HSK1 --pages 20-60
  node scripts/hsk-courses/ocr-pages.mjs --book all --pages all

Options:
  --book HSK1|HSK2|HSK3|all      Book to OCR. Default: all
  --pages all|20-60|20,21,22      Pages to OCR. Default: all
  --dpi 180|220|300               Render DPI. Default: 220
  --psm 6|4|11                    Tesseract page segmentation mode. Default: 6
  --force                         Re-OCR pages even if they already exist
  --keep-images                   Keep rendered PNG files
`);
}

async function processBook(book, options) {
  const pdfPath = path.join(ROOT_DIR, book.pdf);
  if (!fs.existsSync(pdfPath)) throw new Error(`Missing PDF: ${pdfPath}`);

  const totalPages = getPdfPageCount(pdfPath);
  const pages = parsePageSpec(options.pages || "all", totalPages);
  const dpi = Number(options.dpi || 220);
  const psm = Number(options.psm || 6);
  const outputPath = ocrPagesPathForBook(book);
  const existing = fs.existsSync(outputPath) && !options.force
    ? readExistingPages(outputPath)
    : new Map();
  const pageTexts = new Map(existing);

  console.log(`[${book.level}] OCR ${pages.length}/${totalPages} pages`);
  for (const page of pages) {
    if (pageTexts.has(page) && !options.force) {
      console.log(`[${book.level}] page ${page}: cached`);
      continue;
    }

    const imagePath = renderPage(pdfPath, page, dpi);
    const text = ocrImage(imagePath, psm).trim();
    pageTexts.set(page, { page, text });
    console.log(`[${book.level}] page ${page}: ${text.length} chars`);
    if (!options["keep-images"]) fs.rmSync(imagePath, { force: true });
    writeOcrPages(outputPath, book, totalPages, pageTexts);
  }

  writeOcrPages(outputPath, book, totalPages, pageTexts);
  console.log(`[${book.level}] wrote ${outputPath}`);
}

function readExistingPages(outputPath) {
  try {
    const data = JSON.parse(fs.readFileSync(outputPath, "utf8"));
    return new Map((data.pages ?? []).map((page) => [Number(page.page), page]));
  } catch {
    return new Map();
  }
}

function writeOcrPages(outputPath, book, totalPages, pageTexts) {
  writeJson(outputPath, {
    book: book.level,
    sourceBook: book.pdf,
    totalPages,
    pages: [...pageTexts.values()].sort((a, b) => a.page - b.page),
  });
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
