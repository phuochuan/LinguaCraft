import { HskLevel, type LearningItemType, type Vocabulary } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { VocabularyImportValidationError } from "./errors";
import { removeVocabularyImages, storeVocabularyImage, type StoredVocabularyImage } from "./storage";
import type { VocabularyImportConfirmItem } from "./types";

export interface VocabularyImportSummary {
  total: number;
  created: number;
  reused: number;
  skipped: number;
  failed: number;
}

export interface VocabularyImportResult {
  summary: VocabularyImportSummary;
  vocabularies: Array<Vocabulary & { imageUrls: string[] }>;
  errors: Array<{ page: number; reason: string }>;
}

interface PreparedItem {
  item: VocabularyImportConfirmItem;
  imageUrls: string[];
}

function normalizeChineseKey(value: string): string {
  return value.trim().replace(/\s+/gu, "");
}

function normalizeChineseValue(value: string, contentType: LearningItemType): string {
  return contentType === "GRAMMAR"
    ? value.trim().replace(/\s+/gu, " ")
    : normalizeChineseKey(value);
}

function itemKey(chinese: string, contentType: LearningItemType): string {
  return `${contentType}:${normalizeChineseKey(chinese)}`;
}

export async function getLessonForVocabularyImport(lessonId: string) {
  return prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      chapter: { select: { course: { select: { hskLevel: true } } } },
      vocabularies: {
        select: { vocabulary: { select: { hanzi: true, contentType: true } } },
      },
    },
  });
}

export async function importLessonVocabularies(
  lessonId: string,
  items: VocabularyImportConfirmItem[],
): Promise<VocabularyImportResult> {
  const lesson = await getLessonForVocabularyImport(lessonId);
  if (!lesson) throw new VocabularyImportValidationError("Lesson không tồn tại");

  const existingLessonItems = new Set(
    lesson.vocabularies.map(({ vocabulary }) => itemKey(vocabulary.hanzi, vocabulary.contentType)),
  );
  const uniqueItems: VocabularyImportConfirmItem[] = [];
  const seenPayload = new Set<string>();
  let skipped = 0;

  for (const item of items) {
    const contentType = item.contentType as LearningItemType;
    const normalized = normalizeChineseValue(item.chinese, contentType);
    const key = itemKey(normalized, contentType);
    if (existingLessonItems.has(key) || seenPayload.has(key)) {
      skipped += 1;
      continue;
    }
    seenPayload.add(key);
    uniqueItems.push({ ...item, chinese: normalized, contentType });
  }

  if (uniqueItems.length === 0) {
    return {
      summary: { total: items.length, created: 0, reused: 0, skipped, failed: 0 },
      vocabularies: [],
      errors: [],
    };
  }

  const hskLevel = lesson.chapter.course.hskLevel as HskLevel;
  const existingBank = await prisma.vocabulary.findMany({
    where: {
      hskLevel,
      hanzi: { in: uniqueItems.map((item) => item.chinese) },
      contentType: { in: [...new Set(uniqueItems.map((item) => item.contentType as LearningItemType))] },
    },
  });
  const existingBankByItem = new Map(
    existingBank.map((vocabulary) => [itemKey(vocabulary.hanzi, vocabulary.contentType), vocabulary]),
  );
  const itemsToCreate = uniqueItems.filter((item) => !existingBankByItem.has(itemKey(item.chinese, item.contentType as LearningItemType)));
  const storedImages: StoredVocabularyImage[] = [];
  const prepared: PreparedItem[] = [];

  try {
    for (const item of itemsToCreate) {
      const imageUrls: string[] = [];
      for (const image of item.images ?? []) {
        const stored = await storeVocabularyImage(lessonId, item.chinese, image);
        storedImages.push(stored);
        imageUrls.push(stored.url);
      }
      prepared.push({ item, imageUrls });
    }

    const imported = await prisma.$transaction(async (tx) => {
      const currentLast = await tx.lessonVocabulary.aggregate({
        where: { lessonId },
        _max: { sortOrder: true },
      });
      let sortOrder = (currentLast._max.sortOrder ?? -1) + 1;
      const attached: Array<Vocabulary & { imageUrls: string[] }> = [];

      for (const item of uniqueItems) {
        const existing = existingBankByItem.get(itemKey(item.chinese, item.contentType as LearningItemType));
        const preparedItem = prepared.find((candidate) => candidate.item === item);
        const vocabulary = existing ?? await tx.vocabulary.create({
          data: {
            hanzi: item.chinese,
            pinyin: item.pinyin ?? "",
            hanViet: "",
            meaningVi: item.meaning ?? "",
            hskLevel,
            contentType: item.contentType as LearningItemType,
          },
        });
        const imageUrls = existing ? [] : (preparedItem?.imageUrls ?? []);
        if (!existing && imageUrls.length > 0) {
          await tx.$executeRaw`
            UPDATE "vocabulary"
            SET "imageUrls" = ${imageUrls}::text[]
            WHERE "id" = ${vocabulary.id}
          `;
        }

        await tx.lessonVocabulary.create({
          data: { lessonId, vocabularyId: vocabulary.id, sortOrder },
        });
        sortOrder += 1;
        attached.push({ ...vocabulary, imageUrls });
      }
      return attached;
    });

    return {
      summary: {
        total: items.length,
        created: itemsToCreate.length,
        reused: uniqueItems.length - itemsToCreate.length,
        skipped,
        failed: 0,
      },
      vocabularies: imported,
      errors: [],
    };
  } catch (error) {
    await removeVocabularyImages(storedImages);
    throw error;
  }
}
