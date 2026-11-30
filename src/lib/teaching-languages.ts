export const TEACHING_LANGUAGES = [
  { code: "zh", name: "Tiếng Trung" },
  { code: "en", name: "Tiếng Anh" },
  { code: "ja", name: "Tiếng Nhật" },
  { code: "ko", name: "Tiếng Hàn" },
  { code: "fr", name: "Tiếng Pháp" },
  { code: "de", name: "Tiếng Đức" },
  { code: "es", name: "Tiếng Tây Ban Nha" },
  { code: "vi", name: "Tiếng Việt" },
] as const;

export type TeachingLanguage = (typeof TEACHING_LANGUAGES)[number]["code"];
export const TEACHING_LANGUAGE_CODES = TEACHING_LANGUAGES.map((language) => language.code) as [TeachingLanguage, ...TeachingLanguage[]];

export function teachingLanguageNames(codes: string[]) {
  return codes.map((code) => TEACHING_LANGUAGES.find((language) => language.code === code)?.name ?? code);
}
