import { prisma } from "@/lib/prisma";
import { generateZhAudio } from "@/lib/tts";

type VocabularyAudioResult = {
  url: string;
  cached: boolean;
};

const pendingAudio = new Map<string, Promise<VocabularyAudioResult>>();

async function createOrGetVocabularyAudio(vocabularyId: string): Promise<VocabularyAudioResult> {
  const vocabulary = await prisma.vocabulary.findUnique({
    where: { id: vocabularyId },
    select: { id: true, hanzi: true, audioUrl: true },
  });
  if (!vocabulary) throw new Error("VOCABULARY_NOT_FOUND");
  if (vocabulary.audioUrl?.trim()) return { url: vocabulary.audioUrl.trim(), cached: true };

  const audioUrl = await generateZhAudio(vocabulary.hanzi);
  if (!audioUrl) throw new Error("AUDIO_GENERATION_FAILED");

  const updated = await prisma.vocabulary.updateMany({
    where: { id: vocabulary.id, audioUrl: null },
    data: { audioUrl },
  });
  if (updated.count > 0) return { url: audioUrl, cached: false };

  const concurrentlyUpdated = await prisma.vocabulary.findUnique({
    where: { id: vocabulary.id },
    select: { audioUrl: true },
  });
  return { url: concurrentlyUpdated?.audioUrl ?? audioUrl, cached: true };
}

export async function ensureVocabularyAudio(
  vocabularyId: string,
): Promise<VocabularyAudioResult> {
  const existing = pendingAudio.get(vocabularyId);
  if (existing) return existing;

  const request = createOrGetVocabularyAudio(vocabularyId);
  pendingAudio.set(vocabularyId, request);
  try {
    return await request;
  } finally {
    if (pendingAudio.get(vocabularyId) === request) pendingAudio.delete(vocabularyId);
  }
}
