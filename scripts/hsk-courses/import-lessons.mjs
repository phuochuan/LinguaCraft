#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import {
  BOOKS,
  ROOT_DIR,
  normalizeBookKey,
  normalizeLessonFile,
  parseArgs,
  readJson,
  reviewPathForBook,
  selectedBooks,
  validateLessonFile,
} from "./common.mjs";

const prisma = new PrismaClient();

function usage() {
  console.log(`Usage:
  node scripts/hsk-courses/import-lessons.mjs --book HSK1 --dry-run
  node scripts/hsk-courses/import-lessons.mjs --book HSK1 --publish
  node scripts/hsk-courses/import-lessons.mjs --book all --replace-existing --publish

Options:
  --book HSK1|HSK2|HSK3|all      Review file(s) to import. Default: all
  --file path/to/review.json      Import a specific review JSON file
  --dry-run                       Validate and print counts, do not write DB
  --publish                       Mark generated courses and lessons as published
  --replace-existing              Delete deterministic generated course before import
  --update-existing-vocab         Update existing vocabulary rows found by hanzi+hskLevel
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

function generatedIds(level, lessonNumber) {
  const prefix = `${level.toLowerCase()}-textbook`;
  return {
    courseId: `course-${prefix}`,
    chapterId: `chapter-${prefix}-main`,
    lessonId: `lesson-${prefix}-${String(lessonNumber).padStart(3, "0")}`,
  };
}

async function upsertVocabulary(item, options) {
  const existing = await prisma.vocabulary.findFirst({
    where: { hanzi: item.hanzi, hskLevel: item.hskLevel },
    orderBy: { createdAt: "asc" },
  });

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
  };

  if (existing) {
    if (!options["update-existing-vocab"]) return existing;
    return await prisma.vocabulary.update({
      where: { id: existing.id },
      data: {
        ...data,
        audioUrl: existing.audioUrl,
      },
    });
  }

  return await prisma.vocabulary.create({ data });
}

async function importCourse(file, options) {
  const level = file.course.hskLevel;
  const ids = generatedIds(level, 1);
  const publish = Boolean(options.publish);

  if (options["replace-existing"]) {
    await prisma.course.deleteMany({ where: { id: ids.courseId } });
  }

  const course = await prisma.course.upsert({
    where: { id: ids.courseId },
    create: {
      id: ids.courseId,
      title: file.course.title,
      description: file.course.description,
      hskLevel: level,
      isPublished: publish,
      sortOrder: Number(level.replace("HSK", "")),
    },
    update: {
      title: file.course.title,
      description: file.course.description,
      hskLevel: level,
      isPublished: publish,
      sortOrder: Number(level.replace("HSK", "")),
    },
  });

  const chapter = await prisma.chapter.upsert({
    where: { id: ids.chapterId },
    create: {
      id: ids.chapterId,
      courseId: course.id,
      title: `${level.replace("HSK", "HSK ")} - Bài học`,
      sortOrder: 1,
    },
    update: {
      courseId: course.id,
      title: `${level.replace("HSK", "HSK ")} - Bài học`,
      sortOrder: 1,
    },
  });

  const counts = { lessons: 0, vocabularyLinks: 0, vocabCreatedOrUpdated: 0 };

  for (const [index, lesson] of file.lessons.entries()) {
    const lessonNumber = Number.isFinite(Number(lesson.lessonNumber)) ? Number(lesson.lessonNumber) : index + 1;
    const lessonId = generatedIds(level, lessonNumber).lessonId;

    await prisma.lesson.upsert({
      where: { id: lessonId },
      create: {
        id: lessonId,
        chapterId: chapter.id,
        title: lesson.title,
        titleChinese: lesson.titleChinese,
        pinyin: lesson.pinyin,
        durationMins: lesson.durationMins,
        content: lesson.content,
        sortOrder: index + 1,
        isPublished: publish,
      },
      update: {
        chapterId: chapter.id,
        title: lesson.title,
        titleChinese: lesson.titleChinese,
        pinyin: lesson.pinyin,
        durationMins: lesson.durationMins,
        content: lesson.content,
        sortOrder: index + 1,
        isPublished: publish,
      },
    });

    await prisma.lessonVocabulary.deleteMany({ where: { lessonId } });

    const seenVocabIds = new Set();
    const links = [];
    for (const [vocabIndex, vocabItem] of lesson.vocabulary.entries()) {
      const vocab = await upsertVocabulary(vocabItem, options);
      counts.vocabCreatedOrUpdated += 1;
      if (seenVocabIds.has(vocab.id)) continue;
      seenVocabIds.add(vocab.id);
      links.push({ lessonId, vocabularyId: vocab.id, sortOrder: vocabIndex });
    }

    if (links.length > 0) {
      await prisma.lessonVocabulary.createMany({ data: links, skipDuplicates: true });
      counts.vocabularyLinks += links.length;
    }

    counts.lessons += 1;
  }

  return { courseId: course.id, chapterId: chapter.id, ...counts };
}

async function summarizeFile(filePath, book) {
  if (!fs.existsSync(filePath)) throw new Error(`Missing review file: ${filePath}`);
  const file = normalizeLessonFile(readJson(filePath), book);
  const validation = validateLessonFile(file);
  const vocabularyCount = file.lessons.reduce((sum, lesson) => sum + lesson.vocabulary.length, 0);
  const blockCount = file.lessons.reduce((sum, lesson) => sum + lesson.content.blocks.length, 0);
  return { file, validation, vocabularyCount, blockCount };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    usage();
    return;
  }

  const selected = filesFromOptions(options);
  const summaries = [];

  for (const { book, filePath } of selected) {
    const summary = await summarizeFile(filePath, book);
    summaries.push({ book, filePath, ...summary });
    console.log(`[${book.level}] ${filePath}`);
    console.log({
      lessons: summary.file.lessons.length,
      vocabulary: summary.vocabularyCount,
      blocks: summary.blockCount,
      errors: summary.validation.errors.length,
      warnings: summary.validation.warnings.length,
    });
    for (const warning of summary.validation.warnings.slice(0, 5)) console.log(`  warning: ${warning}`);
    for (const error of summary.validation.errors.slice(0, 5)) console.log(`  error: ${error}`);
  }

  if (summaries.some((summary) => !summary.validation.ok)) {
    throw new Error("Validation failed. Fix review JSON before import.");
  }

  if (options["dry-run"]) {
    console.log("dry-run complete; no database writes");
    return;
  }

  for (const summary of summaries) {
    const result = await importCourse(summary.file, options);
    console.log(`[${summary.book.level}] imported`, result);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
