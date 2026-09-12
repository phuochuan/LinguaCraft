import { s3Service } from "@/lib/s3-service";

const MANAGED_KEY_PREFIXES = ["audio/", "images/", "videos/"];

export function isManagedMediaKey(value: string): boolean {
  return MANAGED_KEY_PREFIXES.some((prefix) => value.startsWith(prefix));
}

export function normalizeMediaReference(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized) return null;
  if (isManagedMediaKey(normalized)) return normalized;

  try {
    const key = s3Service.objectKeyFromUrl(normalized);
    return key && isManagedMediaKey(key) ? key : normalized;
  } catch {
    return normalized;
  }
}

export function normalizeMediaReferences<T>(value: T): T {
  if (typeof value === "string") return normalizeMediaReference(value) as T;
  if (Array.isArray(value)) return value.map(normalizeMediaReferences) as T;
  if (!value || typeof value !== "object" || value instanceof Date) return value;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, normalizeMediaReferences(item)]),
  ) as T;
}

export async function resolveMediaUrl(value: string | null | undefined): Promise<string | null> {
  if (!value) return null;
  return isManagedMediaKey(value) ? s3Service.getPresignedUrl(value) : value;
}

export async function resolveMediaReferences<T>(value: T): Promise<T> {
  const signedUrls = new Map<string, Promise<string>>();

  const visit = async (current: unknown): Promise<unknown> => {
    if (typeof current === "string") {
      if (!isManagedMediaKey(current)) return current;
      let pending = signedUrls.get(current);
      if (!pending) {
        pending = s3Service.getPresignedUrl(current);
        signedUrls.set(current, pending);
      }
      return pending;
    }
    if (Array.isArray(current)) return Promise.all(current.map(visit));
    if (!current || typeof current !== "object" || current instanceof Date) return current;

    const prototype = Object.getPrototypeOf(current);
    if (prototype !== Object.prototype && prototype !== null) return current;
    const entries = await Promise.all(
      Object.entries(current).map(async ([key, item]) => [key, await visit(item)] as const),
    );
    return Object.fromEntries(entries);
  };

  return await visit(value) as T;
}

export async function deleteManagedMedia(value: string | null | undefined): Promise<void> {
  const normalized = normalizeMediaReference(value);
  if (normalized && isManagedMediaKey(normalized)) await s3Service.delete(normalized);
}
