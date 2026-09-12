import { s3Service } from "@/lib/s3-service";
import { buildContentObjectKey } from "@/lib/s3-object-key.cjs";
import { VocabularyImportValidationError } from "./errors";
import type { ParsedVocabularyImage } from "./types";

export interface StoredVocabularyImage {
  provider: "s3";
  path: string;
  url: string;
}

export async function storeVocabularyImage(
  _lessonId: string,
  chineseText: string,
  image: ParsedVocabularyImage,
): Promise<StoredVocabularyImage> {
  const encoded = image.dataUrl.split(",", 2)[1];
  if (!encoded) throw new VocabularyImportValidationError("Ảnh preview không hợp lệ");

  const buffer = Buffer.from(encoded, "base64");
  const baseKey = buildContentObjectKey({
    directory: "images/words",
    text: chineseText,
    extension: "png",
  });
  const path = await s3Service.uploadUnique({
    key: baseKey,
    body: buffer,
    contentType: "image/png",
    cacheControl: "private, max-age=31536000, immutable",
  });
  return { provider: "s3", path, url: path };
}

export async function removeVocabularyImages(images: StoredVocabularyImage[]): Promise<void> {
  await Promise.all(images.map(async (image) => {
    try {
      await s3Service.delete(image.path);
    } catch (error) {
      console.error("[vocabulary-import] Unable to clean S3 image:", error instanceof Error ? error.message : error);
    }
  }));
}
