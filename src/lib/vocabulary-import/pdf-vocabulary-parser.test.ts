import assert from "node:assert/strict";
import { parsePdfVocabulary, parseVocabularyPage } from "./pdf-vocabulary-parser";
import { refineVocabularyWithDeepSeek } from "./deepseek-refiner";
import { PdfVocabularyParserError } from "./errors";

async function run() {
  const simple = parseVocabularyPage("wǒ\n我\nTôi", 1);
  assert.deepEqual(
    simple.vocabularies.map(({ chinese, pinyin, meaning }) => ({ chinese, pinyin, meaning })),
    [{ chinese: "我", pinyin: "wǒ", meaning: "Tôi" }],
  );

  const apology = parseVocabularyPage("duì bu qǐ\n对不起\nXin lỗi", 2);
  assert.deepEqual(
    apology.vocabularies.map(({ chinese, pinyin, meaning }) => ({ chinese, pinyin, meaning })),
    [{ chinese: "对不起", pinyin: "duì bu qǐ", meaning: "Xin lỗi" }],
  );

  const multiple = parseVocabularyPage(
    "hǎo\n好\nTốt\n\nhěn hǎo\n很好\n\nbù hǎo\n不好",
    3,
  );
  assert.deepEqual(
    multiple.vocabularies.map(({ chinese, pinyin, meaning }) => ({ chinese, pinyin, meaning })),
    [
      { chinese: "好", pinyin: "hǎo", meaning: "Tốt" },
      { chinese: "很好", pinyin: "hěn hǎo", meaning: null },
      { chinese: "不好", pinyin: "bù hǎo", meaning: null },
    ],
  );

  const longSentence = parseVocabularyPage(
    "wǒ měi tiān dōu hé tóng xué yì qǐ xué xí hàn yǔ\n我每天都和同学一起学习汉语。\nTôi học tiếng Trung cùng bạn học mỗi ngày.",
    4,
  );
  assert.equal(longSentence.vocabularies[0]?.contentType, "SENTENCE");
  assert.equal(longSentence.vocabularies[0]?.pinyin, "wǒ měi tiān dōu hé tóng xué yì qǐ xué xí hàn yǔ");

  const grammar = parseVocabularyPage("yì biān… yì biān…\n一边……一边……\nVừa… vừa…", 5);
  assert.equal(grammar.vocabularies[0]?.contentType, "GRAMMAR");

  const imageOnly = parseVocabularyPage("", 4, [{
    id: "image",
    dataUrl: "data:image/png;base64,AA==",
    width: 100,
    height: 100,
    x: null,
    y: null,
    page: 4,
  }]);
  assert.equal(imageOnly.vocabularies.length, 0);
  assert.match(imageOnly.error?.reason ?? "", /no selectable text layer/iu);

  await assert.rejects(
    () => parsePdfVocabulary(Buffer.from("%PDF-1.7\ninvalid")),
    (error: unknown) => error instanceof PdfVocabularyParserError,
  );

  const original = {
    chinese: "你妤",
    pinyin: "ni hao",
    meaning: "chao",
    contentType: "WORD" as const,
    images: [{
      id: "original-image",
      dataUrl: "data:image/png;base64,AA==",
      width: 100,
      height: 100,
      x: null,
      y: null,
      page: 5,
    }],
    source: { page: 5 },
    confidence: 0.7,
  };
  let sentBody = "";
  let completedBatches = 0;
  const fetcher = (async (_input: string | URL | Request, init?: RequestInit) => {
    sentBody = String(init?.body ?? "");
    return new Response(JSON.stringify({
      choices: [{
        finish_reason: "stop",
        message: {
          content: JSON.stringify({
            learningItems: [{
              sourceIds: ["vocab-0"],
              sourcePage: 5,
              sourceLines: [1],
              contentType: "PHRASE",
              chinese: "你好",
              pinyin: "nǐ hǎo",
              meaning: "xin chào",
            }],
          }),
        },
      }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  const [refined] = await refineVocabularyWithDeepSeek([original], {
    apiKey: "test-key",
    model: "test-model",
    fetcher,
    onProgress: ({ completed }) => { completedBatches = completed; },
  });
  assert.equal(refined.chinese, "你好");
  assert.equal(refined.pinyin, "nǐ hǎo");
  assert.equal(refined.meaning, "xin chào");
  assert.equal(refined.contentType, "PHRASE");
  assert.deepEqual(refined.images, original.images);
  assert.deepEqual(refined.source, { page: 5, lines: [1] });
  assert.doesNotMatch(sentBody, /data:image|original-image|"images"/u);
  const sentRequest = JSON.parse(sentBody) as {
    messages: Array<{ role: string; content: string }>;
    thinking: { type: string };
  };
  const userMessage = sentRequest.messages.find((message) => message.role === "user")?.content ?? "";
  assert.match(userMessage, /"id":"vocab-0"/u);
  assert.equal(sentRequest.thinking.type, "disabled");
  assert.equal(completedBatches, 1);

  const mergeFetcher = (async () => new Response(JSON.stringify({
    choices: [{
      finish_reason: "stop",
      message: {
        content: JSON.stringify({
          learningItems: [{
            sourceIds: ["vocab-0", "vocab-1"],
            sourcePage: 6,
            sourceLines: [1, 2],
            contentType: "SENTENCE",
            chinese: "我每天学习汉语。",
            pinyin: "wǒ měi tiān xué xí hàn yǔ",
            meaning: "Tôi học tiếng Trung mỗi ngày.",
          }],
        }),
      },
    }],
  }), { status: 200, headers: { "Content-Type": "application/json" } })) as typeof fetch;
  const splitSentence = parseVocabularyPage("我每天学习\n汉语。", 6).vocabularies;
  const merged = await refineVocabularyWithDeepSeek(splitSentence, {
    apiKey: "test-key",
    model: "test-model",
    fetcher: mergeFetcher,
    sourcePages: [{ page: 6, text: "我每天学习\n汉语。" }],
  });
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.chinese, "我每天学习汉语。");
  assert.equal(merged[0]?.contentType, "SENTENCE");

  console.log("Vocabulary PDF parser tests passed");
}

void run();
