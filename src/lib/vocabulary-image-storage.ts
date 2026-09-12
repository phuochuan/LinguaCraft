import { isManagedMediaKey, normalizeMediaReference } from "@/lib/media-storage";
import { s3Service } from "@/lib/s3-service";
import { buildContentObjectKey } from "@/lib/s3-object-key.cjs";

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const MAX_VOCABULARY_IMAGE_SIZE = 5 * 1024 * 1024;
export const MAX_VOCABULARY_IMAGES = 6;
export const ALLOWED_VOCABULARY_IMAGE_TYPES = Object.keys(MIME_EXTENSIONS);

function hasValidSignature(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === "image/png") {
    return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (mimeType === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return buffer.length >= 12
      && buffer.subarray(0, 4).toString("ascii") === "RIFF"
      && buffer.subarray(8, 12).toString("ascii") === "WEBP";
  }
  return false;
}

export async function storeVocabularyLibraryImage(file: File, chineseText: string): Promise<string> {
  const extension = MIME_EXTENSIONS[file.type];
  if (!extension) throw new Error("UNSUPPORTED_IMAGE_TYPE");
  if (file.size === 0 || file.size > MAX_VOCABULARY_IMAGE_SIZE) {
    throw new Error("INVALID_IMAGE_SIZE");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasValidSignature(buffer, file.type)) throw new Error("INVALID_IMAGE_CONTENT");

  const baseKey = buildContentObjectKey({
    directory: "images/words",
    text: chineseText || file.name,
    extension,
  });
  return s3Service.uploadUnique({
    key: baseKey,
    body: buffer,
    contentType: file.type,
    cacheControl: "private, max-age=31536000, immutable",
  });
}

export async function removeVocabularyLibraryImages(urls: string[]): Promise<void> {
  await Promise.all(urls.map(async (url) => {
    const key = normalizeMediaReference(url);
    const isVocabularyImage = key?.startsWith("images/words/") || key?.startsWith("images/vocabulary/");
    if (!key || !isManagedMediaKey(key) || !isVocabularyImage) return;
    try {
      await s3Service.delete(key);
    } catch (error) {
      console.error("[vocabulary-image-cleanup]", error instanceof Error ? error.message : error);
    }
  }));
}

export function validateVocabularyImageUrls(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_VOCABULARY_IMAGES) {
    throw new Error("INVALID_IMAGE_URLS");
  }
  const urls = [...new Set(value.map((url) => typeof url === "string" ? url.trim() : ""))];
  const normalizedUrls = urls.map((url) => normalizeMediaReference(url) ?? "");
  const isAllowedReference = (url: string) => {
    if (isManagedMediaKey(url) || url.startsWith("/")) return true;
    try {
      return new URL(url).protocol === "https:";
    } catch {
      return false;
    }
  };
  if (normalizedUrls.some((url) => !url || !isAllowedReference(url))) {
    throw new Error("INVALID_IMAGE_URLS");
  }
  return normalizedUrls;
}
