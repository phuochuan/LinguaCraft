import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";

export function slugifyExamName(value: string): string {
  const slug = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase()
    .replace(/đ/gu, "d")
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 80);
  return slug || "hsk-exam";
}

export function safeFilename(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[\\/\u0000-\u001f]/gu, "-")
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, 255) || "file";
}

export function stableHash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function jsonForResponse<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (_key, item) => typeof item === "bigint" ? item.toString() : item)) as T;
}

export function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

