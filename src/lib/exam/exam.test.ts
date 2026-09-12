import assert from "node:assert/strict";
import { scoreExamAnswer } from "./answer";
import { normalizedTranscriptSchema } from "./contracts";
import {
  buildDeepgramListenEndpoint,
  createDeepgramCallbackToken,
  normalizeDeepgramCallback,
  parseCallbackBasicAuth,
  verifyDeepgramCallbackToken,
} from "./deepgram";
import { attachExamPdfImages, deterministicMapping, validateExamMappingSemantics } from "./mapper";

assert.equal(scoreExamAnswer("SINGLE_CHOICE", { value: "C" }, "C"), true);
assert.equal(scoreExamAnswer("FILL_BLANK_TEXT", { value: "不会写" }, "  不会写  "), true);
assert.equal(scoreExamAnswer("SENTENCE_ORDERING", { value: ["我", "学习", "汉语"] }, ["我", "学习", "汉语"]), true);
assert.equal(scoreExamAnswer("MATCHING", { value: { A: "2", B: "1" } }, { B: "1", A: "2" }), true);

const transcript = normalizedTranscriptSchema.parse({
  schemaVersion: 1,
  language: "zh",
  languageProbability: 0.98,
  durationMs: 2200,
  text: "会读",
  segments: [{ id: "seg-000001", startMs: 0, endMs: 2200, text: "会读", words: [] }],
  warnings: [],
});
assert.equal(transcript.segments[0].endMs, 2200);

const callbackToken = createDeepgramCallbackToken();
assert.equal(verifyDeepgramCallbackToken(callbackToken.token, callbackToken.hash), true);
assert.equal(verifyDeepgramCallbackToken(`${callbackToken.token}x`, callbackToken.hash), false);
const basic = Buffer.from(`job-1:${callbackToken.token}`, "utf8").toString("base64");
assert.deepEqual(parseCallbackBasicAuth(`Basic ${basic}`), { jobId: "job-1", token: callbackToken.token });
const callback = new URL("https://funchinese.io.vn/api/webhooks/deepgram/exam-stt");
callback.username = "job-1";
callback.password = callbackToken.token;
const { endpoint: deepgramEndpoint } = buildDeepgramListenEndpoint(callback);
assert.equal(deepgramEndpoint.searchParams.get("callback_method"), "post");

const deepgram = normalizeDeepgramCallback({
  metadata: { request_id: "dg-request-1", duration: 4.35 },
  results: {
    channels: [{
      detected_language: "zh",
      alternatives: [{
        transcript: "会读，不会写。",
        confidence: 0.98,
        words: [
          { word: "会读", punctuated_word: "会读，", start: 0.1, end: 1.1, confidence: 0.99 },
          { word: "不会写", punctuated_word: "不会写。", start: 2.2, end: 4.35, confidence: 0.98 },
        ],
      }],
    }],
    utterances: [
      {
        id: "utt-1",
        start: 0.1,
        end: 4.35,
        transcript: "会读，不会写。",
        words: [
          { word: "会读", punctuated_word: "会读，", start: 0.1, end: 1.1 },
          { word: "不会写", punctuated_word: "不会写。", start: 2.2, end: 4.35 },
        ],
      },
    ],
  },
});
assert.equal(deepgram.requestId, "dg-request-1");
assert.equal(deepgram.transcript.durationMs, 4350);
assert.equal(deepgram.transcript.segments[0].words[1].text, "不会写。");
assert.throws(() => validateExamMappingSemantics({
  schemaVersion: 1,
  questions: [
    {
      questionNumber: 1,
      section: "READING",
      partKey: "reading-1",
      partTitle: "Reading",
      questionType: "FILL_BLANK_TEXT",
      groupKey: null,
      groupTitle: null,
      passage: null,
      questionText: "A",
      options: [],
      correctAnswer: null,
      explanation: null,
      transcript: null,
      audio: null,
      sourceIds: [],
      imageSourceIds: [],
      confidence: 0.5,
      warnings: [],
    },
    {
      questionNumber: 1,
      section: "READING",
      partKey: "reading-1",
      partTitle: "Reading",
      questionType: "FILL_BLANK_TEXT",
      groupKey: null,
      groupTitle: null,
      passage: null,
      questionText: "B",
      options: [],
      correctAnswer: null,
      explanation: null,
      transcript: null,
      audio: null,
      sourceIds: [],
      imageSourceIds: [],
      confidence: 0.5,
      warnings: [],
    },
  ],
  unmatchedPdfNodeIds: [],
  unmatchedAudioSegmentIds: [],
  warnings: [],
}), /Trùng question number 1/u);

const rangedDraft = deterministicMapping({
  schemaVersion: 1,
  totalPages: 1,
  pages: [{
    page: 1,
    text: "",
    images: [],
    blocks: [40, 41, 70, 71].map((questionNumber, order) => ({
      id: `pdf-q-${questionNumber}`,
      kind: "QUESTION" as const,
      text: `${questionNumber}. 测试`,
      order,
      questionNumber,
      lines: [order + 1],
    })),
  }],
  warnings: [],
}, {
  schemaVersion: 1,
  language: "zh",
  languageProbability: null,
  durationMs: 1,
  text: "",
  segments: [],
  warnings: [],
}, "HSK3");
assert.deepEqual(rangedDraft.questions.map((question) => question.section), [
  "LISTENING",
  "READING",
  "READING",
  "WRITING",
]);

for (const [level, numbers, expected] of [
  ["HSK1", [20, 21], ["LISTENING", "READING"]],
  ["HSK2", [35, 36], ["LISTENING", "READING"]],
  ["HSK4", [45, 46, 86], ["LISTENING", "READING", "WRITING"]],
  ["HSK5", [45, 46, 91], ["LISTENING", "READING", "WRITING"]],
  ["HSK6", [50, 51, 101], ["LISTENING", "READING", "WRITING"]],
] as const) {
  const mapping = deterministicMapping({
    schemaVersion: 1,
    totalPages: 1,
    pages: [{
      page: 1,
      text: "",
      images: [],
      blocks: numbers.map((questionNumber, order) => ({
        id: `${level}-${questionNumber}`,
        kind: "QUESTION" as const,
        text: `${questionNumber}. 测试`,
        order,
        questionNumber,
        lines: [order + 1],
      })),
    }],
    warnings: [],
  }, { ...transcript, segments: [], text: "" }, level);
  assert.deepEqual(mapping.questions.map((question) => question.section), expected);
}

const imagePdf = {
  schemaVersion: 1 as const,
  imageExtractionVersion: 1 as const,
  totalPages: 1,
  pages: [{
    page: 1,
    text: "1. 请选择\nA.\nB.",
    images: ["a", "b"].map((suffix, order) => ({
      id: `pdf-img-${suffix}`,
      page: 1,
      order,
      width: 320,
      height: 240,
      checksum: suffix.repeat(64),
      assetId: `asset-${suffix}`,
    })),
    blocks: [
      { id: "pdf-q-1", kind: "QUESTION" as const, text: "1. 请选择", order: 0, questionNumber: 1, lines: [1] },
      { id: "pdf-o-a", kind: "OPTION" as const, text: "A.", order: 1, questionNumber: 1, optionKey: "A", lines: [2] },
      { id: "pdf-o-b", kind: "OPTION" as const, text: "B.", order: 2, questionNumber: 1, optionKey: "B", lines: [3] },
    ],
  }],
  warnings: [],
};
const imageDraft = attachExamPdfImages({
  schemaVersion: 1,
  questions: [{
    questionNumber: 1,
    section: "LISTENING",
    partKey: "listening-1",
    partTitle: "第一部分",
    questionType: "SINGLE_CHOICE",
    groupKey: null,
    groupTitle: null,
    passage: null,
    questionText: "请选择",
    options: [
      { key: "A", text: null, sourceIds: ["pdf-o-a"], imageSourceId: null },
      { key: "B", text: null, sourceIds: ["pdf-o-b"], imageSourceId: null },
    ],
    correctAnswer: null,
    explanation: null,
    transcript: null,
    audio: null,
    sourceIds: ["pdf-q-1"],
    imageSourceIds: [],
    confidence: 0.8,
    warnings: [],
  }],
  unmatchedPdfNodeIds: [],
  unmatchedAudioSegmentIds: [],
  warnings: [],
}, imagePdf);
assert.equal(imageDraft.questions[0].questionType, "IMAGE_CHOICE");
assert.deepEqual(imageDraft.questions[0].options.map((option) => option.imageSourceId), ["pdf-img-a", "pdf-img-b"]);

console.log("exam domain tests passed");
