#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";
import {
  BOOKS,
  GENERATED_DIR,
  ROOT_DIR,
  dedupeVocabulary,
  normalizeVocabularyItem,
  parseArgs,
  readJson,
} from "./common.mjs";
import { s3ObjectExists, uploadPrivateObject } from "../lib/s3-storage.mjs";
import keyHelpers from "../../src/lib/s3-object-key.cjs";

loadEnvConfig(ROOT_DIR);

const prisma = new PrismaClient();
const DEFAULT_AZURE_REGION = "koreacentral";
const DEFAULT_AZURE_VOICE = "zh-CN-XiaomengNeural";
const DEFAULT_OUTPUT_FORMAT = "audio-24khz-48kbitrate-mono-mp3";

function usage() {
  console.log(`Usage:
  node scripts/hsk-vocabulary/import.mjs --book HSK1 --dry-run
  node scripts/hsk-vocabulary/import.mjs --book all --with-audio

Options:
  --book HSK1|HSK2|HSK3|all      Review file(s) to import. Default: all
  --file path/to/review.json      Import a specific review JSON file
  --dry-run                       Validate and print counts, do not write DB
  --update-existing               Update existing hanzi+hskLevel records
  --with-audio                    Generate TTS audio and upload it to private S3
  --limit 50                      Import only first N rows
`);
}

function selectedReviewFiles(args) {
  if (args.file) return [path.resolve(ROOT_DIR, String(args.file))];
  if (!args.book || args.book === "all") {
    return Object.values(BOOKS).map((book) => path.join(GENERATED_DIR, book.review));
  }
  const key = String(args.book).toUpperCase();
  if (!BOOKS[key]) throw new Error(`Unknown book: ${args.book}`);
  return [path.join(GENERATED_DIR, BOOKS[key].review)];
}

function azureConfig() {
  const region = process.env.AZURE_SPEECH_REGION?.trim() || DEFAULT_AZURE_REGION;
  return {
    endpoint: (
      process.env.AZURE_SPEECH_ENDPOINT?.trim()
      || `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`
    ).replace(/\/+$/, ""),
    key: process.env.AZURE_SPEECH_KEY?.trim() || "",
    outputFormat: process.env.AZURE_SPEECH_OUTPUT_FORMAT?.trim() || DEFAULT_OUTPUT_FORMAT,
    userAgent: process.env.AZURE_SPEECH_USER_AGENT?.trim() || "chinese-learning",
    voice: process.env.AZURE_SPEECH_VOICE?.trim() || DEFAULT_AZURE_VOICE,
  };
}

function escapeXml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function ttsVariant() {
  const config = azureConfig();
  const parts = [];
  if (config.voice !== DEFAULT_AZURE_VOICE) parts.push(config.voice);
  if (config.outputFormat !== DEFAULT_OUTPUT_FORMAT) parts.push(config.outputFormat);
  return parts.length > 0 ? parts.join("_") : undefined;
}

async function generateAudioUrl(hanzi) {
  const config = azureConfig();
  if (!config.key) throw new Error("Missing AZURE_SPEECH_KEY");

  const objectKey = keyHelpers.buildContentObjectKey({
    directory: "audio/words",
    text: hanzi,
    extension: "mp3",
    variant: ttsVariant(),
  });
  if (await s3ObjectExists(objectKey)) return objectKey;

  const ssml = `<speak version="1.0" xml:lang="zh-CN"><voice xml:lang="zh-CN" name="${escapeXml(config.voice)}">${escapeXml(hanzi)}</voice></speak>`;
  const response = await fetch(config.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/ssml+xml",
      "Ocp-Apim-Subscription-Key": config.key,
      "User-Agent": config.userAgent,
      "X-Microsoft-OutputFormat": config.outputFormat,
    },
    body: ssml,
  });

  if (!response.ok) throw new Error(`Azure Speech responded with ${response.status}`);

  const audio = Buffer.from(await response.arrayBuffer());
  if (audio.length === 0) throw new Error("Azure Speech returned empty audio");
  await uploadPrivateObject({ key: objectKey, body: audio, contentType: "audio/mpeg" });
  return objectKey;
}

function loadItems(files) {
  const items = [];
  for (const file of files) {
    if (!fs.existsSync(file)) {
      console.warn(`[skip] missing review file: ${file}`);
      continue;
    }
    const source = readJson(file);
    if (!Array.isArray(source)) throw new Error(`Review file must be a JSON array: ${file}`);
    for (const item of source) {
      const normalized = normalizeVocabularyItem(item, item.hskLevel, item.sourceBook || path.basename(file));
      if (normalized) items.push(normalized);
    }
  }
  return dedupeVocabulary(items);
}

async function importItem(item, options) {
  const existing = await prisma.vocabulary.findFirst({
    where: { hanzi: item.hanzi, hskLevel: item.hskLevel },
    select: { id: true, audioUrl: true },
  });

  const audioUrl = options["with-audio"]
    ? await generateAudioUrl(item.hanzi)
    : undefined;

  const data = {
    hanzi: item.hanzi,
    pinyin: item.pinyin,
    hanViet: item.hanViet || "",
    meaningVi: item.meaningVi,
    exampleSentence: item.exampleSentence || null,
    examplePinyin: item.examplePinyin || null,
    exampleVi: item.exampleVi || null,
    hskLevel: item.hskLevel,
    wordType: item.wordType || null,
    ...(audioUrl && { audioUrl }),
  };

  if (existing) {
    if (!options["update-existing"]) return { action: "skipped", id: existing.id };
    const updated = await prisma.vocabulary.update({
      where: { id: existing.id },
      data: {
        ...data,
        audioUrl: audioUrl || existing.audioUrl,
      },
      select: { id: true },
    });
    return { action: "updated", id: updated.id };
  }

  const created = await prisma.vocabulary.create({
    data,
    select: { id: true },
  });
  return { action: "created", id: created.id };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }

  let items = loadItems(selectedReviewFiles(options));
  if (options.limit) items = items.slice(0, Number(options.limit));

  const counts = { total: items.length, created: 0, updated: 0, skipped: 0, failed: 0 };
  console.log(`Preparing to import ${counts.total} vocabulary rows`);

  if (options["dry-run"]) {
    const byLevel = items.reduce((acc, item) => {
      acc[item.hskLevel] = (acc[item.hskLevel] || 0) + 1;
      return acc;
    }, {});
    console.log({ byLevel, sample: items.slice(0, 5) });
    return;
  }

  for (const item of items) {
    try {
      const result = await importItem(item, options);
      counts[result.action] += 1;
      console.log(`[${result.action}] ${item.hskLevel} ${item.hanzi} ${item.pinyin}`);
    } catch (error) {
      counts.failed += 1;
      console.error(`[failed] ${item.hskLevel} ${item.hanzi}:`, error.message);
    }
  }

  console.log(counts);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
