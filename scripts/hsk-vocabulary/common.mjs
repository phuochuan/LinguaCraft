import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import dotenv from "dotenv";

dotenv.config();

export const ROOT_DIR = process.cwd();
export const DATA_DIR = path.join(ROOT_DIR, "data", "hsk-vocabulary");
export const OCR_DIR = path.join(DATA_DIR, "ocr");
export const GENERATED_DIR = path.join(DATA_DIR, "generated");
export const TMP_DIR = path.join(DATA_DIR, "tmp");

export const BOOKS = {
  HSK1: {
    level: "HSK1",
    pdf: "1. HSK 1 Sách giáo khoa .pdf",
    ocr: "hsk1.ocr.txt",
    raw: "hsk1.raw.json",
    review: "hsk1.review.json",
  },
  HSK2: {
    level: "HSK2",
    pdf: "4. HSK 2 Sách giáo khoa.pdf",
    ocr: "hsk2.ocr.txt",
    raw: "hsk2.raw.json",
    review: "hsk2.review.json",
  },
  HSK3: {
    level: "HSK3",
    pdf: "7. HSK 3 Sách giáo khoa.pdf",
    ocr: "hsk3.ocr.txt",
    raw: "hsk3.raw.json",
    review: "hsk3.review.json",
  },
};

export function ensureDirs() {
  for (const dir of [DATA_DIR, OCR_DIR, GENERATED_DIR, TMP_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

export function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: options.encoding ?? "utf8",
    maxBuffer: options.maxBuffer ?? 32 * 1024 * 1024,
    stdio: options.stdio ?? "pipe",
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    const stderr = typeof result.stderr === "string" ? result.stderr : "";
    throw new Error(`${command} ${args.join(" ")} failed (${result.status}): ${stderr.trim()}`);
  }

  return result.stdout;
}

export function requireCommand(command) {
  const result = spawnSync("which", [command], { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`Missing required command: ${command}`);
  }
}

export function getPdfPageCount(pdfPath) {
  const output = run("pdfinfo", [pdfPath]);
  const match = output.match(/^Pages:\s+(\d+)/m);
  if (!match) throw new Error(`Could not read page count from ${pdfPath}`);
  return Number(match[1]);
}

export function parsePageSpec(spec, totalPages) {
  if (!spec || spec === "all") {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set();
  for (const part of String(spec).split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const range = trimmed.match(/^(\d+)-(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      for (let page = start; page <= end; page += 1) {
        if (page >= 1 && page <= totalPages) pages.add(page);
      }
      continue;
    }
    const page = Number(trimmed);
    if (Number.isInteger(page) && page >= 1 && page <= totalPages) pages.add(page);
  }

  return [...pages].sort((a, b) => a - b);
}

export function stableId(...parts) {
  return crypto.createHash("md5").update(parts.join("|")).digest("hex");
}

export function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function normalizeText(value) {
  return String(value ?? "").trim();
}

export function normalizeVocabularyItem(item, fallbackLevel, sourceBook) {
  const hanzi = normalizeText(item.hanzi);
  const pinyin = normalizeText(item.pinyin);
  const meaningVi = normalizeText(item.meaningVi);
  const level = normalizeText(item.hskLevel || fallbackLevel).toUpperCase();

  if (!hanzi || !pinyin || !meaningVi || !/^HSK[1-6]$/.test(level)) return null;

  return {
    hanzi,
    pinyin,
    hanViet: normalizeText(item.hanViet),
    meaningVi,
    exampleSentence: normalizeText(item.exampleSentence) || null,
    examplePinyin: normalizeText(item.examplePinyin) || null,
    exampleVi: normalizeText(item.exampleVi) || null,
    hskLevel: level,
    wordType: normalizeText(item.wordType) || null,
    sourceBook: normalizeText(item.sourceBook) || sourceBook,
    sourcePage: Number.isInteger(Number(item.sourcePage)) ? Number(item.sourcePage) : null,
    confidence: typeof item.confidence === "number" ? item.confidence : null,
  };
}

export function dedupeVocabulary(items) {
  const byKey = new Map();
  for (const item of items) {
    const key = `${item.hskLevel}:${item.hanzi}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
      continue;
    }

    byKey.set(key, {
      ...existing,
      pinyin: existing.pinyin || item.pinyin,
      hanViet: existing.hanViet || item.hanViet,
      meaningVi: existing.meaningVi.length >= item.meaningVi.length ? existing.meaningVi : item.meaningVi,
      exampleSentence: existing.exampleSentence || item.exampleSentence,
      examplePinyin: existing.examplePinyin || item.examplePinyin,
      exampleVi: existing.exampleVi || item.exampleVi,
      wordType: existing.wordType || item.wordType,
      sourcePage: existing.sourcePage ?? item.sourcePage,
      confidence: Math.max(existing.confidence ?? 0, item.confidence ?? 0) || null,
    });
  }

  return [...byKey.values()].sort((a, b) => {
    if (a.hskLevel !== b.hskLevel) return a.hskLevel.localeCompare(b.hskLevel);
    return a.hanzi.localeCompare(b.hanzi, "zh-Hans-CN");
  });
}
