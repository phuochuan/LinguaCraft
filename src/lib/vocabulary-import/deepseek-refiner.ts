import { VocabularyRefinementError } from "./errors";
import {
  LEARNING_ITEM_TYPES,
  type LearningItemTypeValue,
  type ParsedVocabulary,
} from "./types";

const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";
const MAX_ITEMS_PER_REQUEST = 30;
const CHINESE_CHARACTER = /[\u3400-\u4DBF\u4E00-\u9FFF]/u;

interface RefinementItem {
  id: string;
  chinese: string;
  pinyin: string | null;
  meaning: string | null;
  contentType: LearningItemTypeValue;
  page: number;
  lines: number[];
}

interface DeepSeekRefinement {
  sourceIds?: unknown;
  sourcePage?: unknown;
  sourceLines?: unknown;
  contentType?: unknown;
  chinese?: unknown;
  pinyin?: unknown;
  meaning?: unknown;
}

interface DeepSeekResponse {
  choices?: Array<{
    finish_reason?: string;
    message?: { content?: string | null };
  }>;
}

export interface DeepSeekRefinerOptions {
  apiKey?: string;
  model?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  sourcePages?: Array<{ page: number; text: string }>;
  onProgress?: (progress: { completed: number; total: number }) => void | Promise<void>;
}

function numberPageLines(text: string): string {
  return text
    .split(/\r?\n/gu)
    .map((line, index) => `${index + 1}: ${line}`)
    .join("\n");
}

function buildMessages(items: RefinementItem[], sourcePages: Array<{ page: number; text: string }>) {
  const pageContext = sourcePages
    .map((page) => `--- PAGE ${page.page} ---\n${numberPageLines(page.text)}`)
    .join("\n");
  return [
    {
      role: "system",
      content: `Bạn là chuyên gia từ điển Trung–Việt và giáo viên HSK.
Hãy phân đoạn và chuẩn hóa learning item từ PDF. Learning item có 4 loại:
- WORD: một từ vựng đơn.
- PHRASE: cụm từ/cách nói cố định.
- SENTENCE: một câu hoàn chỉnh, kể cả câu bị xuống nhiều dòng.
- GRAMMAR: cấu trúc hoặc mẫu ngữ pháp như "一边……一边……".
Bạn ĐƯỢC PHÉP ghép nhiều candidate/source line thành một item hoặc tách một candidate thành nhiều item khi bố cục PDF yêu cầu. Không được cắt câu chỉ vì xuống dòng.
Mỗi kết quả phải có sourceIds, sourcePage và sourceLines để truy vết. Chỉ lấy nội dung thật trong source page; bỏ heading, số trang và trang trí.
Giữ nguyên thứ tự đọc. Chỉ sửa chữ Hán khi chắc chắn đó là lỗi trích xuất/OCR.
Pinyin phải dùng chữ thường, dấu thanh đúng trên nguyên âm (ví dụ: nǐ hǎo), cách nhau theo âm tiết.
Với WORD/PHRASE/SENTENCE, meaning là nghĩa hoặc bản dịch tự nhiên bằng tiếng Việt. Với GRAMMAR, meaning là giải thích ngắn gọn cách dùng/công thức.
Chỉ trả về JSON object đúng dạng {"learningItems":[{"sourceIds":["vocab-0"],"sourcePage":1,"sourceLines":[2,3,4],"contentType":"WORD","chinese":"你好","pinyin":"nǐ hǎo","meaning":"xin chào"}]}.`,
    },
    {
      role: "user",
      content: `Candidate do parser tìm được:\n${JSON.stringify(items)}\n\nRaw text có đánh số dòng:\n${pageContext}`,
    },
  ];
}

function cleanString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().replace(/\s+/gu, " ").slice(0, maxLength);
  return cleaned || null;
}

function asLearningItemType(value: unknown, fallback: LearningItemTypeValue): LearningItemTypeValue {
  return typeof value === "string" && LEARNING_ITEM_TYPES.includes(value as LearningItemTypeValue)
    ? value as LearningItemTypeValue
    : fallback;
}

function cleanNumberArray(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is number => Number.isInteger(item) && item > 0))].slice(0, 100);
}

function applyRefinements(
  originals: ParsedVocabulary[],
  refinements: DeepSeekRefinement[],
  offset: number,
): ParsedVocabulary[] {
  const originalById = new Map(originals.map((item, index) => [`vocab-${offset + index}`, item]));
  const usedImageIds = new Set<string>();
  const result: ParsedVocabulary[] = [];

  for (const refined of refinements) {
    const sourceIds = Array.isArray(refined.sourceIds)
      ? refined.sourceIds.filter((id): id is string => typeof id === "string" && originalById.has(id))
      : [];
    const sources = sourceIds.map((id) => originalById.get(id)!).filter(Boolean);
    const sourcePage = Number.isInteger(refined.sourcePage) && Number(refined.sourcePage) > 0
      ? Number(refined.sourcePage)
      : sources[0]?.source.page;
    if (!sourcePage) continue;

    const chineseRaw = cleanString(refined.chinese, 512);
    if (!chineseRaw || !CHINESE_CHARACTER.test(chineseRaw)) continue;
    const fallbackType = sources[0]?.contentType ?? "WORD";
    const contentType = asLearningItemType(refined.contentType, fallbackType);
    const chinese = contentType === "GRAMMAR"
      ? chineseRaw
      : chineseRaw.replace(/\s+/gu, "");
    const images = sources
      .flatMap((source) => source.images)
      .filter((image) => {
        if (usedImageIds.has(image.id)) return false;
        usedImageIds.add(image.id);
        return true;
      });
    const confidence = sources.length > 0
      ? Math.min(...sources.map((source) => source.confidence))
      : 0.7;

    result.push({
      chinese,
      pinyin: cleanString(refined.pinyin, 1000) ?? sources[0]?.pinyin ?? null,
      meaning: cleanString(refined.meaning, 2000) ?? sources[0]?.meaning ?? null,
      contentType,
      images,
      source: {
        page: sourcePage,
        lines: cleanNumberArray(refined.sourceLines).length > 0
          ? cleanNumberArray(refined.sourceLines)
          : [...new Set(sources.flatMap((source) => source.source.lines ?? []))],
      },
      confidence,
    });
  }

  return result.length > 0 ? result : originals;
}

async function refineChunk(
  items: ParsedVocabulary[],
  offset: number,
  sourcePages: Array<{ page: number; text: string }>,
  options: Required<Pick<DeepSeekRefinerOptions, "apiKey" | "model" | "fetcher" | "timeoutMs">>,
): Promise<ParsedVocabulary[]> {
  // Deliberately construct a text-only payload. In particular, never serialize images/data URLs.
  const payload: RefinementItem[] = items.map((item, index) => ({
    id: `vocab-${offset + index}`,
    chinese: item.chinese,
    pinyin: item.pinyin,
    meaning: item.meaning,
    contentType: item.contentType,
    page: item.source.page,
    lines: item.source.lines ?? [],
  }));

  let response: Response;
  try {
    response = await options.fetcher(DEEPSEEK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${options.apiKey}`,
      },
      body: JSON.stringify({
        model: options.model,
        messages: buildMessages(payload, sourcePages),
        response_format: { type: "json_object" },
        thinking: { type: "disabled" },
        temperature: 0.1,
        max_tokens: 8192,
      }),
      signal: AbortSignal.timeout(options.timeoutMs),
    });
  } catch (error) {
    const reason = error instanceof Error && error.name === "TimeoutError"
      ? "DeepSeek phản hồi quá thời gian"
      : "Không thể kết nối DeepSeek";
    throw new VocabularyRefinementError(reason);
  }

  if (!response.ok) {
    throw new VocabularyRefinementError(`DeepSeek trả lỗi HTTP ${response.status}`);
  }

  let data: DeepSeekResponse;
  try {
    data = await response.json() as DeepSeekResponse;
  } catch (error) {
    if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
      throw new VocabularyRefinementError("DeepSeek phản hồi quá thời gian");
    }
    throw new VocabularyRefinementError("DeepSeek trả về dữ liệu không hợp lệ");
  }

  const choice = data.choices?.[0];
  if (choice?.finish_reason === "length") {
    throw new VocabularyRefinementError("Kết quả DeepSeek bị cắt ngắn");
  }

  const content = choice?.message?.content?.trim();
  if (!content) throw new VocabularyRefinementError("DeepSeek không trả về nội dung");

  try {
    const parsed = JSON.parse(content) as { learningItems?: unknown };
    if (!Array.isArray(parsed.learningItems)) throw new Error("missing learningItems");
    return applyRefinements(items, parsed.learningItems as DeepSeekRefinement[], offset);
  } catch {
    throw new VocabularyRefinementError("Không đọc được kết quả tinh chỉnh từ DeepSeek");
  }
}

function buildPageAwareChunks(vocabularies: ParsedVocabulary[]): Array<{ items: ParsedVocabulary[]; offset: number }> {
  const chunks: Array<{ items: ParsedVocabulary[]; offset: number }> = [];
  let offset = 0;

  while (offset < vocabularies.length) {
    const start = offset;
    const firstPage = vocabularies[offset].source.page;
    while (offset < vocabularies.length && vocabularies[offset].source.page === firstPage) offset += 1;
    const pageItems = vocabularies.slice(start, offset);

    if (pageItems.length > MAX_ITEMS_PER_REQUEST) {
      for (let index = 0; index < pageItems.length; index += MAX_ITEMS_PER_REQUEST) {
        chunks.push({ items: pageItems.slice(index, index + MAX_ITEMS_PER_REQUEST), offset: start + index });
      }
      continue;
    }

    const previous = chunks.at(-1);
    if (previous && previous.items.length + pageItems.length <= MAX_ITEMS_PER_REQUEST) {
      previous.items.push(...pageItems);
    } else {
      chunks.push({ items: [...pageItems], offset: start });
    }
  }
  return chunks;
}

export async function refineVocabularyWithDeepSeek(
  vocabularies: ParsedVocabulary[],
  options: DeepSeekRefinerOptions = {},
): Promise<ParsedVocabulary[]> {
  if (vocabularies.length === 0) return [];

  const apiKey = options.apiKey ?? process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new VocabularyRefinementError("Chưa cấu hình DEEPSEEK_API_KEY để tinh chỉnh từ vựng");
  }

  const resolvedOptions = {
    apiKey,
    model: options.model
      ?? process.env.DEEPSEEK_VOCABULARY_MODEL
      ?? process.env.DEEPSEEK_MODEL
      ?? "deepseek-v4-flash",
    fetcher: options.fetcher ?? fetch,
    timeoutMs: options.timeoutMs ?? 150_000,
  };
  const refined: ParsedVocabulary[] = [];
  const chunks = buildPageAwareChunks(vocabularies);
  const total = chunks.length;

  for (const [chunkIndex, chunk] of chunks.entries()) {
    const chunkPages = new Set(chunk.items.map((item) => item.source.page));
    const sourcePages = (options.sourcePages ?? []).filter((page) => chunkPages.has(page.page));
    refined.push(...await refineChunk(chunk.items, chunk.offset, sourcePages, resolvedOptions));
    await options.onProgress?.({
      completed: chunkIndex + 1,
      total,
    });
  }
  return refined;
}
