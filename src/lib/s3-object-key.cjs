const { createHash } = require("node:crypto");
const { extname } = require("node:path");

const DEFAULT_MAX_STEM_LENGTH = 120;

function shortFingerprint(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 8);
}

function sanitizeS3FilenameStem(value, fallback = "file", maxLength = DEFAULT_MAX_STEM_LENGTH) {
  const source = String(value ?? "").normalize("NFC");
  let stem = source
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .replace(/\s+/gu, "_")
    .replace(/[\\/]+/gu, "-")
    .replace(/^[.\s]+|[.\s]+$/gu, "");

  if (!stem || stem === "." || stem === "..") stem = fallback;
  const codePoints = Array.from(stem);
  if (codePoints.length > maxLength) stem = codePoints.slice(0, maxLength).join("");
  return stem;
}

function sanitizeExtension(extension, fallback = "bin") {
  const normalized = String(extension ?? "").toLowerCase().replace(/^\.+/u, "");
  return /^[a-z0-9]{1,10}$/u.test(normalized) ? normalized : fallback;
}

function originalFilenameStem(filename) {
  const source = String(filename ?? "").normalize("NFC");
  const extension = extname(source);
  return extension ? source.slice(0, -extension.length) : source;
}

function buildContentObjectKey({ directory, text, extension, variant }) {
  const originalText = String(text ?? "").normalize("NFC").trim();
  const stem = sanitizeS3FilenameStem(originalText, "media");
  const canonicalText = originalText.replace(/\s+/gu, "_");
  const wasLossy = stem !== canonicalText || Array.from(canonicalText).length > DEFAULT_MAX_STEM_LENGTH;
  const safetySuffix = wasLossy ? `_safe-${shortFingerprint(originalText)}` : "";
  const variantSuffix = variant ? `_${sanitizeS3FilenameStem(variant, "variant", 48)}` : "";
  const safeDirectory = String(directory ?? "").replace(/^\/+|\/+$/gu, "");
  if (!safeDirectory || safeDirectory.includes("..")) throw new Error("Invalid S3 key directory");
  return `${safeDirectory}/${stem}${safetySuffix}${variantSuffix}.${sanitizeExtension(extension)}`;
}

function buildUploadedObjectKey({ directory, label, originalFilename, extension }) {
  const sourceStem = String(label ?? "").trim() || originalFilenameStem(originalFilename) || "media";
  const sourceExtension = extension || extname(String(originalFilename ?? "")).slice(1);
  return buildContentObjectKey({ directory, text: sourceStem, extension: sourceExtension });
}

function appendDuplicateSuffix(key, duplicateNumber) {
  if (!Number.isInteger(duplicateNumber) || duplicateNumber < 1) throw new Error("Invalid duplicate number");
  const slashIndex = key.lastIndexOf("/");
  const dotIndex = key.lastIndexOf(".");
  const hasExtension = dotIndex > slashIndex;
  return hasExtension
    ? `${key.slice(0, dotIndex)}_${duplicateNumber}${key.slice(dotIndex)}`
    : `${key}_${duplicateNumber}`;
}

module.exports = {
  appendDuplicateSuffix,
  buildContentObjectKey,
  buildUploadedObjectKey,
  sanitizeExtension,
  sanitizeS3FilenameStem,
};
