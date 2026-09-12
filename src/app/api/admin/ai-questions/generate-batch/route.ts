// src/app/api/admin/ai-questions/generate-batch/route.ts
// POST — DeepSeek tạo câu hỏi cho nhiều Vocabulary cùng lúc
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import type { AiQuestion, LearningItemType } from "@prisma/client";
import { getVocabularyImageUrlMap } from "@/lib/vocabulary-images";

const DEEPSEEK_QUIZ_PROMPT_VERSION = "deepseek-quiz-v3-learning-items";

type BatchQuestionPayload = {
  hanzi?: string;
  type?: string;
  questionText: string;
  correctAnswer?: string;
  options?: unknown;
  explanation?: string;
  imageUrl?: string;
};

type BatchResult = {
  vocabularyId: string;
  hanzi: string;
  savedCount: number;
  questionCount?: number;
  questions?: Array<{ type: string; questionText: string; generatedBy?: string }>;
  error?: string;
};

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return true;
}

async function callDeepSeek(prompt: string): Promise<string | null> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    console.warn("[DEEPSEEK_API_KEY] DEEPSEEK_API_KEY not set");
    return null;
  }

  const systemPrompt = `Bạn là giáo viên tiếng Trung thiết kế quiz cho người Việt mới học. Đầu vào là learning item loại WORD, PHRASE, SENTENCE hoặc GRAMMAR. Mục tiêu là kiểm tra đúng một kỹ năng nhỏ trong mỗi câu, rõ ràng và tạo cảm giác có thể làm được.

NGUYÊN TẮC ĐỘ KHÓ
- Bám đúng HSK, contentType và dữ liệu của từng learning item đầu vào.
- Không cắt hoặc rút gọn nội dung SENTENCE/GRAMMAR đích. Câu ví dụ tự tạo cho WORD/PHRASE tối đa 12 chữ.
- Không thành ngữ, kiến thức văn hóa khó, câu mẹo, phủ định kép hoặc đáp án mơ hồ.
- Viết câu hỏi và giải thích bằng tiếng Việt tự nhiên, ngắn gọn.
- Ngữ cảnh gần gũi: chào hỏi, gia đình, lớp học, ăn uống, mua sắm, thời gian, đi lại, sở thích.

ĐA DẠNG CÂU HỎI
Với MỖI learning item, tạo đúng 5 câu và không lặp questionText:
1. MEANING: chọn nghĩa tiếng Việt.
2. PINYIN: chọn pinyin đúng, có dấu thanh.
3. LISTENING: questionText không chứa chữ Hán hoặc pinyin đích; hỏi “Bạn nghe được từ nào?” và correctAnswer là chữ Hán đích.
4. FILL_IN_BLANK: có đúng một chỗ ____; với GRAMMAR kiểm tra thành phần/cấu trúc, với SENTENCE có thể khuyết một cụm hợp lý.
5. Chọn USAGE hoặc TRANSLATION phù hợp contentType:
   - USAGE: với GRAMMAR, chọn câu áp dụng cấu trúc đúng; với WORD/PHRASE, chọn tình huống/câu dùng tự nhiên.
   - TRANSLATION: dịch một cụm/câu rất ngắn giữa Trung–Việt.

CHẤT LƯỢNG ĐÁP ÁN NHIỄU
- Mỗi câu có đúng 4 options khác nhau và chỉ 1 đáp án đúng.
- correctAnswer phải trùng chính xác một option.
- Đáp án nhiễu phải hợp lý và cùng loại: nghĩa gần nhau, pinyin dễ nhầm về âm/thanh, hoặc chữ Hán cùng cấp độ.
- Không dùng “đáp án khác”, “cả hai đều đúng”, lựa chọn vô nghĩa hoặc khác loại quá rõ.
- Không để questionText vô tình tiết lộ correctAnswer.

GIẢI THÍCH
- Một câu ngắn: nêu nghĩa/cách đọc/cách dùng đúng.
- Với FILL_IN_BLANK hoặc USAGE, viết lại câu hoàn chỉnh trong explanation.

FORMAT BẮT BUỘC
Chỉ trả về một JSON array hợp lệ, không markdown và không text bên ngoài. Mỗi object có đủ:
{
  "hanzi": "trùng chính xác chữ Hán đầu vào",
  "type": "MEANING|PINYIN|LISTENING|FILL_IN_BLANK|USAGE|TRANSLATION",
  "questionText": "câu hỏi",
  "correctAnswer": "đáp án đúng",
  "options": ["đúng hoặc nhiễu 1", "...", "...", "..."],
  "explanation": "giải thích ngắn"
}

Tự kiểm tra trước khi trả lời: đúng 5 câu cho mỗi learning item; không làm mất phần nào của câu/cấu trúc đích; 4 option duy nhất; đáp án đúng xuất hiện đúng một lần; không vượt trình độ.`;

  const requestBody = {
    model: "deepseek-chat",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt },
    ],
    temperature: 0.65,
    max_tokens: 6000,
  };

  console.log("[DeepSeek Batch] Sending question-generation request");

  try {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify(requestBody),
    });

    console.log("[DeepSeek Batch] Response status:", res.status);

    if (!res.ok) {
      const errText = await res.text();
      console.error("[DeepSeek Batch] API error:", res.status, errText.slice(0, 500));
      return null;
    }

    const data = await res.json();
    const rawContent = data.choices?.[0]?.message?.content?.trim() ?? "";
    const cleaned = rawContent.replace(/^```json\s*/i, "").replace(/\s*```$/i, "").trim();

    return cleaned;
  } catch (err) {
    console.error("[DeepSeek Batch] Request error:", err);
    return null;
  }
}

// ─── Save a single question to DB ─────────────────────────────────────────────

// Map AI type label → Prisma QuestionType enum
type QuestionTypeEnum =
  | "MULTIPLE_CHOICE"
  | "FILL_BLANK"
  | "MATCHING"
  | "WORD_ORDER"
  | "FREE_WRITE"
  | "TRANSLATION"
  | "SPEAKING"
  | "LISTENING";

const AI_TYPE_MAP: Record<string, QuestionTypeEnum> = {
  MEANING:  "MULTIPLE_CHOICE",
  USAGE:    "MULTIPLE_CHOICE",
  SYNONYM:  "MULTIPLE_CHOICE",
  PINYIN:   "MULTIPLE_CHOICE",
  COMPARISON: "MULTIPLE_CHOICE",
  FILL_IN_BLANK: "FILL_BLANK",
  LISTENING: "LISTENING",
  TRANSLATION: "TRANSLATION",
};

function mapQuestionType(type: string | undefined): QuestionTypeEnum {
  if (!type) return "MULTIPLE_CHOICE";
  return AI_TYPE_MAP[type.toUpperCase()] ?? "MULTIPLE_CHOICE";
}

function ensureThreeDistractors(values: string[], fallbackLabel: string): string[] {
  const result = [...new Set(values.filter(Boolean))].slice(0, 3);
  while (result.length < 3) result.push(`${fallbackLabel} ${result.length + 1}`);
  return result;
}

async function upsertQuestion(vocab: {
  id: string;
  hanzi: string;
  pinyin: string | null;
  meaningVi: string;
  hskLevel: string;
  contentType: LearningItemType;
  imageUrls: string[];
}, q: BatchQuestionPayload) {
  const questionText = String(q.questionText ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
  const fallbackAnswer = vocab.meaningVi || vocab.pinyin || vocab.hanzi;
  const correctAnswer = String(q.correctAnswer || fallbackAnswer).normalize("NFC").trim();
  const options = Array.isArray(q.options)
    ? q.options.map(String).map((option) => option.normalize("NFC").trim()).filter(Boolean)
    : [];
  const uniqueOptions = [...new Set(options)];
  if (
    !questionText ||
    questionText.length > 1_000 ||
    !correctAnswer ||
    uniqueOptions.length !== 4 ||
    options.length !== 4 ||
    uniqueOptions.filter((option) => option === correctAnswer).length !== 1
  ) {
    console.warn(`[DeepSeek Batch] Rejected malformed ${q.type ?? "unknown"} question for ${vocab.hanzi}`);
    return null;
  }

  // const imageUrl = q.imageUrl && typeof q.imageUrl === "string" && q.imageUrl.startsWith("http")
  //   ? q.imageUrl
  //   : `https://picsum.photos/seed/${encodeURIComponent(vocab.hanzi)}/400/300`;

  const aiImageUrl = q.imageUrl && typeof q.imageUrl === "string"
    && (q.imageUrl.startsWith("http") || q.imageUrl.startsWith("/"))
    ? q.imageUrl
    : null;
  const imageUrl = vocab.imageUrls[0] ?? aiImageUrl ?? await getWikimediaImage(vocab.hanzi);

  // const imageUrl = await getWikimediaImage(vocab.hanzi, vocab.meaningVi);


  const hskNum = parseInt(String(vocab.hskLevel).replace("HSK", "")) || 1;
  const questionType = mapQuestionType(q.type);

  return prisma.aiQuestion.upsert({
    where: {
      vocabularyId_questionText: {
        vocabularyId: vocab.id,
        questionText,
      },
    },
    update: {
      questionText,
      correctAnswer,
      options: uniqueOptions,
      hskLevel:      hskNum,
      type:          questionType,
      explanation:   q.explanation ?? `${vocab.hanzi} = ${vocab.meaningVi}`,
      imageUrl,
      status:        "pending",
      generatedBy:   "DeepSeek",
      difficulty:    "easy",
      promptUsed:    DEEPSEEK_QUIZ_PROMPT_VERSION,
    },
    create: {
      vocabulary:     { connect: { id: vocab.id } },
      questionText,
      correctAnswer,
      options: uniqueOptions,
      hskLevel:      hskNum,
      type:          questionType,
      explanation:   q.explanation ?? `${vocab.hanzi} = ${vocab.meaningVi}`,
      imageUrl,
      generatedBy:   "DeepSeek",
      difficulty:    "easy",
      promptUsed:    DEEPSEEK_QUIZ_PROMPT_VERSION,
    },
  });
}

// ─── Fallback local question ─────────────────────────────────────────────────
async function generateLocalFallback(vocab: {
  id: string;
  hanzi: string;
  pinyin: string | null;
  meaningVi: string;
  hskLevel: string;
  contentType: LearningItemType;
  imageUrls: string[];
}, limit = 5, excludedQuestionTexts = new Set<string>()) {
  const levelMap: Record<string, "HSK1"|"HSK2"|"HSK3"|"HSK4"|"HSK5"|"HSK6"> = {
    HSK1:"HSK1",HSK2:"HSK2",HSK3:"HSK3",HSK4:"HSK4",HSK5:"HSK5",HSK6:"HSK6",
  };
  const level = levelMap[String(vocab.hskLevel)] ?? "HSK1";

  const useMeaning = Boolean(vocab.meaningVi.trim());
  const correctAnswer = useMeaning ? vocab.meaningVi : (vocab.pinyin || vocab.hanzi);
  const fakeCandidates = await prisma.vocabulary.findMany({
    where: { hskLevel: level, id: { not: vocab.id } },
    select: { hanzi: true, meaningVi: true, pinyin: true, contentType: true },
    take: 50,
    orderBy: { createdAt: "desc" },
  });
  const fakes = [...fakeCandidates].sort((left, right) => (
    Number(right.contentType === vocab.contentType) - Number(left.contentType === vocab.contentType)
  ));
  const fakeOpts = ensureThreeDistractors(fakes
    .map((f) => useMeaning ? f.meaningVi : f.pinyin)
    .filter((value): value is string => Boolean(value?.trim()) && value !== correctAnswer)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3), "Lựa chọn khác");
  const options = [correctAnswer, ...fakeOpts].sort(() => Math.random() - 0.5);

  const pinyinAnswer = vocab.pinyin || vocab.hanzi;
  const pinyinDistractors = ensureThreeDistractors(fakes
    .map((fake) => fake.pinyin)
    .filter((value): value is string => Boolean(value?.trim()) && value !== pinyinAnswer)
    .slice(0, 3), "Pinyin khác");
  const hanziDistractors = ensureThreeDistractors(
    fakes.map((fake) => fake.hanzi).filter(Boolean).slice(0, 3),
    "Nội dung khác",
  );
  const meaningDistractors = ensureThreeDistractors(fakes
    .map((fake) => fake.meaningVi)
    .filter((value) => Boolean(value?.trim()) && value !== vocab.meaningVi)
    .slice(0, 3), "Cách hiểu khác");

  const payloads: BatchQuestionPayload[] = [
    {
      questionText: useMeaning
        ? vocab.contentType === "GRAMMAR"
          ? `Cấu trúc "${vocab.hanzi}" được dùng như thế nào?`
          : `Nghĩa của "${vocab.hanzi}" là gì?`
        : `Phiên âm của "${vocab.hanzi}" là gì?`,
      correctAnswer,
      options,
      type: useMeaning ? "MEANING" : "PINYIN",
      explanation: useMeaning
        ? `${vocab.hanzi} (${vocab.pinyin ?? ""}) = ${vocab.meaningVi}`
        : `${vocab.hanzi} được phiên âm là ${correctAnswer}.`,
      imageUrl: vocab.imageUrls[0],
    },
    {
      questionText: `"${vocab.hanzi}" được phiên âm như thế nào?`,
      correctAnswer: pinyinAnswer,
      options: [pinyinAnswer, ...pinyinDistractors],
      type: "PINYIN",
      explanation: `${vocab.hanzi} được phiên âm là ${pinyinAnswer}.`,
      imageUrl: vocab.imageUrls[0],
    },
    {
      questionText: "Bạn nghe được nội dung nào?",
      correctAnswer: vocab.hanzi,
      options: [vocab.hanzi, ...hanziDistractors],
      type: "LISTENING",
      explanation: `Audio đọc ${vocab.hanzi} (${pinyinAnswer}).`,
      imageUrl: vocab.imageUrls[0],
    },
    {
      questionText: `Điền từ phù hợp: ____ (${vocab.meaningVi})`,
      correctAnswer: vocab.hanzi,
      options: [vocab.hanzi, ...hanziDistractors],
      type: "FILL_IN_BLANK",
      explanation: `Điền ${vocab.hanzi}; nội dung này có nghĩa/cách dùng là ${vocab.meaningVi}.`,
      imageUrl: vocab.imageUrls[0],
    },
    {
      questionText: `Chọn bản dịch phù hợp nhất của "${vocab.hanzi}".`,
      correctAnswer: vocab.meaningVi || correctAnswer,
      options: [vocab.meaningVi || correctAnswer, ...meaningDistractors],
      type: "TRANSLATION",
      explanation: `${vocab.hanzi} (${pinyinAnswer}) có nghĩa là ${vocab.meaningVi}.`,
      imageUrl: vocab.imageUrls[0],
    },
  ];

  const generated = await Promise.all(
    payloads
      .filter((payload) => !excludedQuestionTexts.has(payload.questionText))
      .slice(0, Math.max(0, limit))
      .map((payload) => upsertQuestion(vocab, payload)),
  );
  return generated.filter((question): question is AiQuestion => question !== null);
}

// ─── POST ─────────────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  const ok = await requireTeacher();
  if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { vocabularyIds } = await req.json();

  if (!vocabularyIds || !Array.isArray(vocabularyIds) || vocabularyIds.length === 0) {
    return NextResponse.json({ error: "Cần cung cấp vocabularyIds[]" }, { status: 400 });
  }
  if (vocabularyIds.length > 30 || vocabularyIds.some((id) => typeof id !== "string")) {
    return NextResponse.json({ error: "Mỗi lần chỉ được tạo quiz cho tối đa 30 từ" }, { status: 400 });
  }

  const vocabularyRows = await prisma.vocabulary.findMany({
    where: { id: { in: vocabularyIds } },
    select: { id: true, hanzi: true, pinyin: true, meaningVi: true, hskLevel: true, contentType: true, wordType: true, exampleSentence: true },
  });
  const imageUrlMap = await getVocabularyImageUrlMap(vocabularyRows.map((vocabulary) => vocabulary.id));
  const vocabularies = vocabularyRows.map((vocabulary) => ({
    ...vocabulary,
    imageUrls: imageUrlMap.get(vocabulary.id) ?? [],
  }));

  if (vocabularies.length === 0) {
    return NextResponse.json({ error: "Không tìm thấy từ vựng nào" }, { status: 400 });
  }

  console.log("[DeepSeek Batch] Starting batch for", vocabularies.length, "words");

  const results: BatchResult[] = [];
  const maxPerBatch = 3;
  const batches: typeof vocabularies[] = [];

  for (let i = 0; i < vocabularies.length; i += maxPerBatch) {
    batches.push(vocabularies.slice(i, i + maxPerBatch));
  }

  console.log("[DeepSeek Batch] Total batches:", batches.length);

  // Process each batch
  for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
    const batch = batches[batchIdx];
    console.log(`[DeepSeek Batch] Processing batch ${batchIdx + 1}/${batches.length}`);

    const prompt = `Tạo câu hỏi trắc nghiệm cho ${batch.length} learning item sau:\n` +
      batch.map((v) =>
        `- Nội dung: ${v.hanzi} | contentType: ${v.contentType} | HSK: ${v.hskLevel} | Pinyin: ${v.pinyin ?? "?"} | Nghĩa/cách dùng: ${v.meaningVi || "(chưa có)"} | Loại từ: ${v.wordType ?? "?"}${v.exampleSentence ? ` | Mẫu câu tham khảo: ${v.exampleSentence}` : ""}`
      ).join("\n");

    const raw = await callDeepSeek(prompt);
    let parsed: BatchQuestionPayload[] = [];

    if (raw) {
      try {
        parsed = JSON.parse(raw) as BatchQuestionPayload[];
        console.log("[DeepSeek Batch] Parsed questions:", parsed.length);
      } catch {
        console.error("[DeepSeek Batch] JSON parse failed");
      }
    } else {
      console.warn("[DeepSeek Batch] Model returned no usable response for batch", batchIdx + 1);
    }

    // Save each question for each vocabulary word
    for (const vocab of batch) {
      // Get all generated formats for this vocabulary.
      const vocabQuestions = parsed
        .filter((question) => question.hanzi === vocab.hanzi)
        .slice(0, 5);

      console.log(`[DeepSeek Batch] Found ${vocabQuestions.length} questions for "${vocab.hanzi}" (expected 5)`);

      if (vocabQuestions.length > 0) {
        // Save all questions from Claude
        const saved: AiQuestion[] = [];
        for (const q of vocabQuestions) {
          if (!q.questionText) {
            console.warn(`[DeepSeek Batch] Skipping question without text for ${vocab.hanzi}`);
            continue;
          }
          const savedQ = await upsertQuestion(vocab, q);
          if (!savedQ) continue;
          saved.push(savedQ);
          console.log(`[DeepSeek Batch] Saved ${vocab.hanzi} [${q.type}]`);
        }
        if (saved.length < 5) {
          const fallbackQuestions = await generateLocalFallback(
            vocab,
            5 - saved.length,
            new Set(saved.map((question) => question.questionText)),
          );
          saved.push(...fallbackQuestions);
        }
        results.push({
          vocabularyId: vocab.id,
          hanzi: vocab.hanzi,
          savedCount: saved.length,
          questions: saved.map(q => ({ type: q.type, questionText: q.questionText?.slice(0, 40) })),
        });
      } else {
        // Fallback: tạo câu hỏi cục bộ
        console.log(`[DeepSeek Batch] Using local fallback for "${vocab.hanzi}"`);
        const fallbackQuestions = await generateLocalFallback(vocab);
        results.push({
          vocabularyId: vocab.id,
          hanzi: vocab.hanzi,
          savedCount: fallbackQuestions.length,
          questions: fallbackQuestions.map((question) => ({
            type: question.type,
            questionText: question.questionText,
            generatedBy: "fallback",
          })),
        });
      }
    }
  }

  const totalSaved = results.reduce((sum, r) => sum + r.savedCount, 0);
  const questionCounts = await prisma.aiQuestion.groupBy({
    by: ["vocabularyId"],
    where: { vocabularyId: { in: vocabularies.map((vocabulary) => vocabulary.id) } },
    _count: { id: true },
  });
  const questionCountByVocabularyId = new Map(
    questionCounts.map((item) => [item.vocabularyId, item._count.id]),
  );
  const resultsWithCounts = results.map((result) => ({
    ...result,
    questionCount: questionCountByVocabularyId.get(result.vocabularyId) ?? 0,
  }));
  console.log(`[DeepSeek Batch] Complete. Total questions saved: ${totalSaved}`);

  return NextResponse.json({
    message: `Đã tạo ${totalSaved} câu hỏi cho ${results.length} từ`,
    results: resultsWithCounts,
  });
}

async function getWikimediaImage(hanzi: string): Promise<string> {
  try {
    const searchTerm = hanzi; // Tìm bằng hanzi
    const res = await fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=allimages&aisort=timestamp&aidir=descending&ailimit=1&aifrom=${encodeURIComponent(searchTerm)}`
    );
    const data = await res.json();
    if (data.query?.allimages?.[0]?.url) {
      return data.query.allimages[0].url;
    }
  } catch {
    console.warn("[Image] Wikimedia lookup failed for", hanzi);
  }
  return `https://picsum.photos/seed/${encodeURIComponent(hanzi)}/400/300`;
}
