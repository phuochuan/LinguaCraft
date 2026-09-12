#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import { PrismaClient } from "@prisma/client";
import {
  DATA_DIR,
  ROOT_DIR,
  ensureDirs,
  normalizeText,
  parseArgs,
  writeJson,
} from "./common.mjs";

const prisma = new PrismaClient();

const DEFAULT_FILE = "FULL TỪ VỰNG HSK1- HSK6 (2).xlsx";
const VALID_LEVELS = new Set(["HSK1", "HSK2", "HSK3", "HSK4", "HSK5", "HSK6"]);

function usage() {
  console.log(`Usage:
  node scripts/hsk-vocabulary/import-xlsx.mjs --dry-run
  node scripts/hsk-vocabulary/import-xlsx.mjs --delete-existing

Options:
  --file path/to/file.xlsx        Default: ${DEFAULT_FILE}
  --dry-run                       Parse and validate only, do not write DB
  --delete-existing               Delete all Vocabulary rows before import
  --limit 100                     Import only first N rows for testing
`);
}

function parsePinyinAndHanViet(rawPinyin) {
  const value = normalizeText(rawPinyin);
  const match = value.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  if (!match) return { pinyin: value, hanViet: "" };

  return {
    pinyin: normalizeText(match[1]),
    hanViet: normalizeText(match[2]),
  };
}

function parseWorkbook(filePath) {
  const workbook = XLSX.readFile(filePath);
  const items = [];
  const errors = [];

  for (const sheetName of workbook.SheetNames) {
    const level = sheetName.trim().toUpperCase();
    if (!VALID_LEVELS.has(level)) {
      console.warn(`[skip] unsupported sheet: ${sheetName}`);
      continue;
    }

    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
      defval: "",
      raw: false,
    });

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const rowNumber = index + 2;
      const hanzi = normalizeText(row["Từ mới"]);
      const { pinyin, hanViet } = parsePinyinAndHanViet(row["Phiên âm"]);
      const meaningVi = normalizeText(row["Giải thích"]);

      if (!hanzi || !pinyin || !meaningVi) {
        errors.push({ sheet: sheetName, row: rowNumber, reason: "Missing required hanzi/pinyin/meaningVi" });
        continue;
      }

      items.push({
        hanzi,
        pinyin,
        hanViet,
        meaningVi,
        exampleSentence: normalizeText(row["Ví dụ (chữ hán)"]) || null,
        examplePinyin: normalizeText(row["Phiên âm_1"]) || null,
        exampleVi: normalizeText(row["Dịch"]) || null,
        hskLevel: level,
        wordType: null,
        sourceSheet: sheetName,
        sourceRow: rowNumber,
      });
    }
  }

  return { items, errors };
}

function dedupeWithinWorkbook(items) {
  const byKey = new Map();
  const duplicates = [];

  for (const item of items) {
    const key = `${item.hskLevel}:${item.hanzi}`;
    if (byKey.has(key)) {
      duplicates.push({ key, kept: byKey.get(key), dropped: item });
      continue;
    }
    byKey.set(key, item);
  }

  return { items: [...byKey.values()], duplicates };
}

async function backupExistingVocabulary() {
  const [
    vocabulary,
    lessonVocabulary,
    userVocabulary,
    questionVocab,
    aiQuestion,
  ] = await Promise.all([
    prisma.vocabulary.findMany({ orderBy: [{ hskLevel: "asc" }, { hanzi: "asc" }] }),
    prisma.lessonVocabulary.findMany(),
    prisma.userVocabulary.findMany(),
    prisma.questionVocab.findMany(),
    prisma.aiQuestion.findMany(),
  ]);
  const backupDir = path.join(DATA_DIR, "backups");
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(backupDir, `vocabulary-backup-${stamp}.json`);
  writeJson(backupPath, {
    vocabulary,
    lessonVocabulary,
    userVocabulary,
    questionVocab,
    aiQuestion,
  });
  return {
    backupPath,
    count: vocabulary.length,
    relatedCount: lessonVocabulary.length + userVocabulary.length + questionVocab.length + aiQuestion.length,
  };
}

async function importItems(items) {
  const chunkSize = 500;
  let created = 0;

  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    await prisma.vocabulary.createMany({
      data: chunk.map((item) => ({
        hanzi: item.hanzi,
        pinyin: item.pinyin,
        hanViet: item.hanViet,
        meaningVi: item.meaningVi,
        exampleSentence: item.exampleSentence,
        examplePinyin: item.examplePinyin,
        exampleVi: item.exampleVi,
        hskLevel: item.hskLevel,
        wordType: item.wordType,
      })),
    });
    created += chunk.length;
    console.log(`[import] ${created}/${items.length}`);
  }

  return created;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }

  ensureDirs();
  const filePath = path.resolve(ROOT_DIR, String(args.file || DEFAULT_FILE));
  if (!fs.existsSync(filePath)) throw new Error(`Excel file not found: ${filePath}`);

  const parsed = parseWorkbook(filePath);
  const deduped = dedupeWithinWorkbook(parsed.items);
  let items = deduped.items;
  if (args.limit) items = items.slice(0, Number(args.limit));

  const byLevel = items.reduce((acc, item) => {
    acc[item.hskLevel] = (acc[item.hskLevel] || 0) + 1;
    return acc;
  }, {});

  console.log({
    file: filePath,
    parsedRows: parsed.items.length,
    importableRows: items.length,
    errors: parsed.errors.length,
    duplicates: deduped.duplicates.length,
    byLevel,
    sample: items.slice(0, 5),
  });

  if (parsed.errors.length > 0) {
    const errorPath = path.join(DATA_DIR, "generated", "xlsx-import-errors.json");
    writeJson(errorPath, parsed.errors);
    console.warn(`[warn] wrote row errors: ${errorPath}`);
  }

  if (deduped.duplicates.length > 0) {
    const duplicatePath = path.join(DATA_DIR, "generated", "xlsx-import-duplicates.json");
    writeJson(duplicatePath, deduped.duplicates);
    console.warn(`[warn] wrote duplicates: ${duplicatePath}`);
  }

  if (args["dry-run"]) return;

  if (!args["delete-existing"]) {
    throw new Error("Refusing to write DB without --delete-existing. Run --dry-run first.");
  }

  const backup = await backupExistingVocabulary();
  console.log(`[backup] ${backup.count} vocabulary rows and ${backup.relatedCount} related rows -> ${backup.backupPath}`);

  const deleted = await prisma.vocabulary.deleteMany({});
  console.log(`[delete] removed ${deleted.count} vocabulary rows`);

  const created = await importItems(items);
  console.log(`[done] imported ${created} vocabulary rows`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
