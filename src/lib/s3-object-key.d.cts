export function sanitizeS3FilenameStem(value: unknown, fallback?: string, maxLength?: number): string;
export function sanitizeExtension(extension: unknown, fallback?: string): string;
export function buildContentObjectKey(input: {
  directory: string;
  text: string;
  extension: string;
  variant?: string | null;
}): string;
export function buildUploadedObjectKey(input: {
  directory: string;
  label?: string | null;
  originalFilename?: string | null;
  extension?: string | null;
}): string;
export function appendDuplicateSuffix(key: string, duplicateNumber: number): string;
