#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  BOOKS,
  GENERATED_DIR,
  ROOT_DIR,
  ensureCourseDirs,
  normalizeBookKey,
  normalizeLessonFile,
  parseArgs,
  readJson,
  reviewPathForBook,
  selectedBooks,
  validateLessonFile,
  writeJson,
} from "./common.mjs";

function usage() {
  console.log(`Usage:
  node scripts/hsk-courses/validate-lessons.mjs --book HSK1
  node scripts/hsk-courses/validate-lessons.mjs --book all
  node scripts/hsk-courses/validate-lessons.mjs --file data/hsk-courses/generated/hsk1.lessons.review.json

Options:
  --book HSK1|HSK2|HSK3|all      Review file(s) to validate. Default: all
  --file path/to/review.json      Validate a specific file
  --write-normalized              Rewrite file in normalized format
`);
}

function filesFromOptions(options) {
  if (options.file) {
    const filePath = path.resolve(ROOT_DIR, String(options.file));
    const raw = readJson(filePath);
    const key = normalizeBookKey(raw.course?.hskLevel || options.book || "HSK1");
    return [{ book: BOOKS[key], filePath }];
  }

  return selectedBooks(options.book).map((book) => ({
    book,
    filePath: reviewPathForBook(book),
  }));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }

  ensureCourseDirs();
  const report = [];

  for (const { book, filePath } of filesFromOptions(options)) {
    if (!fs.existsSync(filePath)) {
      report.push({ filePath, ok: false, errors: ["File does not exist"], warnings: [] });
      continue;
    }

    const normalized = normalizeLessonFile(readJson(filePath), book);
    const validation = validateLessonFile(normalized);
    const vocabCount = normalized.lessons.reduce((sum, lesson) => sum + lesson.vocabulary.length, 0);
    const blockCount = normalized.lessons.reduce((sum, lesson) => sum + lesson.content.blocks.length, 0);

    report.push({
      filePath,
      ok: validation.ok,
      lessons: normalized.lessons.length,
      vocabulary: vocabCount,
      blocks: blockCount,
      errors: validation.errors,
      warnings: validation.warnings,
    });

    if (options["write-normalized"]) writeJson(filePath, normalized);
  }

  const reportPath = path.join(GENERATED_DIR, "validation-report.json");
  writeJson(reportPath, report);
  for (const item of report) {
    console.log(`${item.ok ? "ok" : "fail"} ${item.filePath} lessons=${item.lessons ?? 0} vocab=${item.vocabulary ?? 0} blocks=${item.blocks ?? 0}`);
    for (const warning of item.warnings.slice(0, 5)) console.log(`  warning: ${warning}`);
    for (const error of item.errors.slice(0, 5)) console.log(`  error: ${error}`);
  }
  console.log(`wrote ${reportPath}`);

  if (report.some((item) => !item.ok)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
