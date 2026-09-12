import assert from "node:assert/strict";
import { retrieveKnowledge } from "./ai-knowledge";

const flashcard = retrieveKnowledge("Flashcard dùng thuật toán gì để lên lịch ôn tập?");
assert.ok(flashcard.length > 0, "flashcard query should retrieve documentation");
assert.ok(flashcard.some(({ chunk }) => chunk.source.endsWith("flashcard.md")), "flashcard documentation should rank in results");

const writing = retrieveKnowledge("Luyện viết chữ Hán sai ba lần thì có gợi ý không?");
assert.ok(writing.some(({ chunk }) => chunk.source.endsWith("hanzi-writing.md")), "hanzi writing documentation should rank in results");

const unrelated = retrieveKnowledge("zxqv nmplk rtwy");
assert.equal(unrelated.length, 0, "unrelated query should not invent matching chunks");

console.log("AI knowledge retrieval tests passed");
