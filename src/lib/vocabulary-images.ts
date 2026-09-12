import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type VocabularyImageRow = {
  id: string;
  imageUrls: string[];
};

export async function getVocabularyImageUrlMap(ids: string[]): Promise<Map<string, string[]>> {
  const uniqueIds = [...new Set(ids)].filter(Boolean);
  if (uniqueIds.length === 0) return new Map();

  const rows = await prisma.$queryRaw<VocabularyImageRow[]>`
    SELECT id, "imageUrls"
    FROM vocabulary
    WHERE id IN (${Prisma.join(uniqueIds)})
  `;
  return new Map(rows.map((row) => [row.id, row.imageUrls ?? []]));
}
