import type { ExamPdfStructure, ExamMapping, NormalizedTranscript } from "./contracts";
import { examMappingSchema } from "./contracts";

const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";

type PdfCandidate = {
  id: string;
  page: number;
  questionNumber: number;
  text: string;
  options: Array<{ id: string; key: string; text: string }>;
  images: Array<{ id: string; page: number; order: number; width: number; height: number }>;
  context: string[];
};

function questionCandidates(pdf: ExamPdfStructure): PdfCandidate[] {
  const result: PdfCandidate[] = [];
  let context: string[] = [];
  for (const page of pdf.pages) {
    for (const block of page.blocks) {
      if (["SECTION", "PART", "INSTRUCTION"].includes(block.kind)) {
        context = [...context.slice(-3), block.text];
      }
      if (block.kind === "QUESTION" && block.questionNumber) {
        result.push({
          id: block.id,
          page: page.page,
          questionNumber: block.questionNumber,
          text: block.text,
          options: [],
          images: page.images.map(({ id, page: imagePage, order, width, height }) => ({ id, page: imagePage, order, width, height })),
          context: [...context],
        });
      } else if (block.kind === "OPTION" && block.optionKey) {
        const owner = [...result].reverse().find((question) => question.questionNumber === block.questionNumber) ?? result.at(-1);
        owner?.options.push({ id: block.id, key: block.optionKey, text: block.text });
      } else if (block.kind === "TEXT") {
        const owner = result.at(-1);
        if (!owner || owner.page !== page.page) continue;
        const option = owner.options.at(-1);
        if (option) option.text = `${option.text} ${block.text}`.trim();
        else owner.text = `${owner.text} ${block.text}`.trim();
      }
    }
  }
  return result;
}

function attachPdfImages(mapping: ExamMapping, pdf: ExamPdfStructure): ExamMapping {
  const imagesByPage = new Map(pdf.pages.map((page) => [page.page, page.images]));
  const validImageIds = new Set(pdf.pages.flatMap((page) => page.images.map((image) => image.id)));
  const pageBySourceId = new Map<string, number>();
  for (const page of pdf.pages) {
    for (const block of page.blocks) pageBySourceId.set(block.id, page.page);
  }
  const claimed = new Set<string>();
  for (const question of mapping.questions) {
    question.imageSourceIds = question.imageSourceIds.filter((id) => validImageIds.has(id));
    for (const id of question.imageSourceIds) claimed.add(id);
    for (const option of question.options) {
      if (option.imageSourceId && validImageIds.has(option.imageSourceId)) claimed.add(option.imageSourceId);
      else option.imageSourceId = null;
    }
  }

  const questionPages = mapping.questions.map((question) => ({
    question,
    page: question.sourceIds.map((id) => pageBySourceId.get(id)).find((page): page is number => page != null) ?? null,
  }));
  for (const [pageNumber, pageImages] of imagesByPage) {
    const entries = questionPages.filter((entry) => entry.page === pageNumber);
    const available = pageImages.filter((image) => !claimed.has(image.id));
    if (available.length === 0) continue;
    if (entries.length === 0) continue;
    const optionCount = entries.reduce((total, entry) => total + entry.question.options.length, 0);
    if (optionCount >= 2 && available.length === optionCount) {
      let imageIndex = 0;
      for (const entry of entries) {
        entry.question.options.forEach((option) => {
          option.imageSourceId = available[imageIndex].id;
          claimed.add(available[imageIndex].id);
          imageIndex += 1;
        });
        if (entry.question.options.length >= 2) entry.question.questionType = "IMAGE_CHOICE";
      }
    } else if (entries.length > 1 && available.length === entries.length) {
      entries.forEach((entry, index) => {
        entry.question.imageSourceIds.push(available[index].id);
        claimed.add(available[index].id);
      });
    } else {
      const target = entries.find((entry) => entry.question.imageSourceIds.length === 0) ?? entries[0];
      target.question.imageSourceIds.push(...available.map((image) => image.id));
      available.forEach((image) => claimed.add(image.id));
    }
  }

  // Some HSK layouts place an image bank on the page immediately before the
  // numbered questions. Keep those images with the nearest following question
  // so they remain visible and can be reassigned during Admin review.
  for (const page of pdf.pages) {
    const available = page.images.filter((image) => !claimed.has(image.id));
    if (available.length === 0) continue;
    const nearest = questionPages
      .filter((entry) => entry.page != null)
      .sort((a, b) => {
        const aDistance = Math.abs((a.page ?? 0) - page.page);
        const bDistance = Math.abs((b.page ?? 0) - page.page);
        if (aDistance !== bDistance) return aDistance - bDistance;
        return (a.page ?? 0) >= page.page ? -1 : 1;
      })[0];
    if (!nearest || nearest.page == null) continue;
    nearest.question.imageSourceIds.push(...available.map((image) => image.id));
    available.forEach((image) => claimed.add(image.id));
  }
  return { ...mapping, imageMappingVersion: 1 };
}

function sectionFromContext(context: string[]): "LISTENING" | "READING" | "WRITING" | null {
  const text = context.join(" ").toLowerCase();
  if (/听力|聽力|listening/u.test(text)) return "LISTENING";
  if (/书写|書寫|writing/u.test(text)) return "WRITING";
  if (/阅读|閱讀|reading/u.test(text)) return "READING";
  return null;
}

function sectionFromHskNumber(level: string, questionNumber: number): "LISTENING" | "READING" | "WRITING" {
  const boundaries: Record<string, { listening: number; reading: number }> = {
    HSK1: { listening: 20, reading: 40 },
    HSK2: { listening: 35, reading: 60 },
    HSK3: { listening: 40, reading: 70 },
    HSK4: { listening: 45, reading: 85 },
    HSK5: { listening: 45, reading: 90 },
    HSK6: { listening: 50, reading: 100 },
  };
  const boundary = boundaries[level] ?? boundaries.HSK3;
  if (questionNumber <= boundary.listening) return "LISTENING";
  if (questionNumber <= boundary.reading) return "READING";
  return "WRITING";
}

function chineseNumber(value: string): number | null {
  if (/^\d+$/u.test(value)) return Number(value);
  const digits: Record<string, number> = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  if (value === "十") return 10;
  if (value.includes("百")) {
    const [hundreds, rest = ""] = value.split("百");
    const tail = chineseNumber(rest) ?? 0;
    return (digits[hundreds] ?? 1) * 100 + tail;
  }
  if (value.includes("十")) {
    const [tens, units = ""] = value.split("十");
    return (digits[tens] ?? 1) * 10 + (digits[units] ?? 0);
  }
  return digits[value] ?? null;
}

function audioWindows(transcript: NormalizedTranscript) {
  const markers = transcript.segments.flatMap((segment, index) => {
    const match = /第\s*([零一二三四五六七八九十百两\d]+)\s*题/u.exec(segment.text);
    const number = match ? chineseNumber(match[1]) : null;
    return number ? [{ number, index, startMs: segment.startMs }] : [];
  });
  return new Map(markers.map((marker, markerIndex) => {
    const next = markers[markerIndex + 1];
    const endIndex = next ? next.index : transcript.segments.length;
    const included = transcript.segments.slice(marker.index, endIndex);
    return [marker.number, {
      segmentIds: included.map((segment) => segment.id),
      suggestedStartMs: marker.startMs,
      suggestedEndMs: next?.startMs ?? transcript.durationMs,
      transcript: included.map((segment) => segment.text).join(""),
    }] as const;
  }));
}

export function deterministicMapping(pdf: ExamPdfStructure, transcript: NormalizedTranscript, level: string): ExamMapping {
  const windows = audioWindows(transcript);
  const seenNumbers = new Set<number>();
  const uniqueCandidates = questionCandidates(pdf).filter((question) => {
    if (seenNumbers.has(question.questionNumber)) return false;
    seenNumbers.add(question.questionNumber);
    return true;
  });
  const questions = uniqueCandidates.map((question) => {
    const section = sectionFromContext(question.context) ?? sectionFromHskNumber(level, question.questionNumber);
    const window = section === "LISTENING" ? windows.get(question.questionNumber) : null;
    const options = question.options.map((option) => ({
      key: option.key,
      text: option.text.replace(/^\s*[A-DＡ-Ｄ]\s*[.．、)]\s*/iu, "").trim() || null,
      sourceIds: [option.id],
      imageSourceId: null,
    }));
    return {
      questionNumber: question.questionNumber,
      section,
      partKey: `${section.toLowerCase()}-part-1`,
      partTitle: question.context.at(-1) || `${section} Part 1`,
      questionType: options.length > 0 ? "SINGLE_CHOICE" as const : "FILL_BLANK_TEXT" as const,
      groupKey: null,
      groupTitle: null,
      passage: null,
      questionText: question.text.replace(/^\s*\d{1,3}\s*[.．、)]\s*/u, "").trim() || null,
      options,
      correctAnswer: null,
      explanation: null,
      transcript: window?.transcript ?? null,
      audio: window ? {
        segmentIds: window.segmentIds,
        suggestedStartMs: window.suggestedStartMs,
        suggestedEndMs: window.suggestedEndMs,
      } : null,
      sourceIds: [question.id],
      imageSourceIds: [],
      confidence: section === "READING" ? 0.62 : window ? 0.55 : 0.35,
      warnings: [window ? "Audio được map bằng marker 第…题; cần Admin review" : "Chưa có AI mapping; cần Admin review"],
    };
  });
  return attachPdfImages({
    schemaVersion: 1,
    imageMappingVersion: 1,
    questions,
    unmatchedPdfNodeIds: [],
    unmatchedAudioSegmentIds: [],
    warnings: ["Sử dụng deterministic draft; cần Admin review"],
  }, pdf);
}

export function validateExamMappingSemantics(mapping: ExamMapping): ExamMapping {
  const seen = new Set<number>();
  for (const question of mapping.questions) {
    if (seen.has(question.questionNumber)) {
      throw new Error(`AI_MAPPING_INVALID: Trùng question number ${question.questionNumber}`);
    }
    seen.add(question.questionNumber);
  }
  return mapping;
}

export function attachExamPdfImages(mapping: ExamMapping, pdf: ExamPdfStructure): ExamMapping {
  return attachPdfImages(mapping, pdf);
}

function buildMessages(pdf: ExamPdfStructure, transcript: NormalizedTranscript, level: string) {
  const candidates = questionCandidates(pdf);
  const segments = transcript.segments.map(({ id, startMs, endMs, text }) => ({ id, startMs, endMs, text }));
  return [
    {
      role: "system",
      content: `Bạn là parser đề thi HSK. Hãy map cấu trúc PDF và transcript audio thành draft có thể review.
Không được tạo nội dung không có trong input. Giữ sourceIds và segmentIds. Nếu không chắc answer, trả null.
section chỉ LISTENING, READING, WRITING. questionType chỉ SINGLE_CHOICE, TRUE_FALSE, IMAGE_CHOICE, FILL_BLANK_CHOICE, FILL_BLANK_TEXT, MATCHING, SENTENCE_ORDERING.
Mỗi image có id/page/order. Gắn ảnh chung của câu vào imageSourceIds; nếu từng đáp án là ảnh thì gắn đúng một imageSourceId cho option. Không được tạo image id mới.
Audio start/end phải nằm trong segment input. Một groupKey có thể dùng chung audio cho nhiều câu.
Chỉ trả JSON object: {"schemaVersion":1,"imageMappingVersion":1,"questions":[{"questionNumber":1,"section":"LISTENING","partKey":"listening-1","partTitle":"第一部分","questionType":"IMAGE_CHOICE","groupKey":null,"groupTitle":null,"passage":null,"questionText":"...","options":[{"key":"A","text":null,"sourceIds":["..."],"imageSourceId":"pdf-img-..."}],"correctAnswer":null,"explanation":null,"transcript":"...","audio":{"segmentIds":["seg-1"],"suggestedStartMs":0,"suggestedEndMs":12000},"sourceIds":["pdf-..."],"imageSourceIds":[],"confidence":0.8,"warnings":[]}],"unmatchedPdfNodeIds":[],"unmatchedAudioSegmentIds":[],"warnings":[]}`,
    },
    {
      role: "user",
      content: JSON.stringify({ level, pdfQuestions: candidates, transcript: { durationMs: transcript.durationMs, segments } }),
    },
  ];
}

function parseDeepSeekJson(content: string): unknown {
  const withoutFence = content
    .trim()
    .replace(/^```(?:json)?\s*/iu, "")
    .replace(/\s*```$/u, "")
    .trim();
  const start = withoutFence.indexOf("{");
  const end = withoutFence.lastIndexOf("}");
  const objectText = start >= 0 && end > start ? withoutFence.slice(start, end + 1) : withoutFence;
  try {
    return JSON.parse(objectText);
  } catch {
    return JSON.parse(objectText.replace(/,\s*([}\]])/gu, "$1"));
  }
}

export async function mapExamDraft(
  pdf: ExamPdfStructure,
  transcript: NormalizedTranscript,
  level: string,
): Promise<ExamMapping> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) return deterministicMapping(pdf, transcript, level);

  let response: Response;
  try {
    response = await fetch(DEEPSEEK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_EXAM_MODEL ?? process.env.DEEPSEEK_MODEL ?? "deepseek-v4-pro",
        messages: buildMessages(pdf, transcript, level),
        response_format: { type: "json_object" },
        thinking: { type: "disabled" },
        temperature: 0.05,
        max_tokens: Number(process.env.EXAM_AI_MAX_TOKENS) || 65_536,
      }),
      signal: AbortSignal.timeout(Number(process.env.EXAM_AI_TIMEOUT_MS) || 15 * 60 * 1000),
    });
  } catch (error) {
    throw new Error(`AI_MAPPING_UNAVAILABLE: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok) throw new Error(`AI_MAPPING_UNAVAILABLE: DeepSeek HTTP ${response.status}`);
  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("AI_MAPPING_INVALID: DeepSeek không trả dữ liệu");
  try {
    return validateExamMappingSemantics(attachPdfImages(examMappingSchema.parse(parseDeepSeekJson(content)), pdf));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ event: "exam_ai_mapping_invalid_fallback", error: message.slice(0, 1000) }));
    const fallback = deterministicMapping(pdf, transcript, level);
    return validateExamMappingSemantics({
      ...fallback,
      warnings: [
        ...fallback.warnings,
        `DeepSeek mapping không hợp lệ; đã dùng deterministic draft: ${message.slice(0, 300)}`,
      ],
    });
  }
}
