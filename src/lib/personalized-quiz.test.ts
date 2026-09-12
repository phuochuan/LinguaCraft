import assert from "node:assert/strict";
import {
  PERSONALIZED_QUIZ_KIND,
  isPersonalizedQuizQuestions,
  normalizeApprovedAiQuestion,
  selectAiQuestionsForVocabulary,
  selectPersonalizedVocabulary,
} from "./personalized-quiz";

function run() {
  const now = new Date("2026-08-14T00:00:00.000Z");
  const vocabulary = ["strong", "new", "wrong", "due"].map((id) => ({ id }));
  const selected = selectPersonalizedVocabulary(
    vocabulary,
    [
      {
        vocabularyId: "strong",
        timesCorrect: 8,
        timesWrong: 0,
        nextReviewAt: new Date("2026-09-01T00:00:00.000Z"),
        lastSeenAt: now,
      },
      {
        vocabularyId: "wrong",
        timesCorrect: 1,
        timesWrong: 3,
        nextReviewAt: new Date("2026-09-01T00:00:00.000Z"),
        lastSeenAt: now,
      },
      {
        vocabularyId: "due",
        timesCorrect: 3,
        timesWrong: 1,
        nextReviewAt: new Date("2026-08-13T00:00:00.000Z"),
        lastSeenAt: now,
      },
    ],
    4,
    now,
    () => 0.5,
  );

  assert.deepEqual(selected.map((item) => item.id), ["wrong", "due", "new", "strong"]);
  assert.equal(isPersonalizedQuizQuestions([
    { quizKind: PERSONALIZED_QUIZ_KIND, vocabId: "v1", answer: "Xin chào" },
  ]), true);
  assert.equal(isPersonalizedQuizQuestions([
    { vocabId: "v1", answer: "Xin chào" },
  ]), true, "legacy personalized sessions remain readable");
  assert.equal(isPersonalizedQuizQuestions([
    { correctAnswer: "Xin chào", originalAnswer: "A" },
  ]), true, "older HSK sessions remain readable");
  assert.equal(isPersonalizedQuizQuestions([
    { vocabId: "v1", correctAnswer: "你好" },
  ]), false, "AI quiz sessions must not be accepted by personalized quiz routes");

  const validAiQuestion = {
    id: "q1",
    vocabularyId: "v1",
    type: "MULTIPLE_CHOICE",
    questionText: "  Chọn nghĩa đúng của 学习  ",
    correctAnswer: "A. Học tập",
    options: ["A. Học tập", "B. Ăn cơm", "C. Đi ngủ", "D. Uống nước"],
    explanation: "学习 có nghĩa là học tập.",
    imageUrl: null,
  };
  assert.deepEqual(normalizeApprovedAiQuestion(validAiQuestion)?.options, [
    "Học tập", "Ăn cơm", "Đi ngủ", "Uống nước",
  ]);
  assert.equal(normalizeApprovedAiQuestion({
    ...validAiQuestion,
    id: "bad",
    options: ["Học tập", "Học tập", "Ăn cơm"],
  }), null, "duplicate options must fall back to a generated meaning question");
  assert.equal(normalizeApprovedAiQuestion({
    ...validAiQuestion,
    id: "unsupported",
    type: "WORD_ORDER",
  }), null, "question types without a compatible student interaction must be ignored");
  assert.equal(normalizeApprovedAiQuestion({
    ...validAiQuestion,
    id: "listening",
    type: "LISTENING",
  })?.type, "LISTENING", "supported listening questions remain eligible");

  const aiSelection = selectAiQuestionsForVocabulary(
    ["v1", "v2", "v3", "v4", "v5", "v6", "v7", "v8", "v9", "v10"],
    [
      validAiQuestion,
      { ...validAiQuestion, id: "q2", vocabularyId: "v2" },
      { ...validAiQuestion, id: "q3", vocabularyId: "v3" },
      { ...validAiQuestion, id: "q4", vocabularyId: "v4" },
      { ...validAiQuestion, id: "q5", vocabularyId: "v5" },
      { ...validAiQuestion, id: "q6", vocabularyId: "v6" },
      { ...validAiQuestion, id: "q7", vocabularyId: "v7" },
      { ...validAiQuestion, id: "q8", vocabularyId: "v8" },
    ],
    0.7,
    () => 0.5,
  );
  assert.equal(aiSelection.size, 7, "a ten-question session should use at most seven AI questions");

  console.log("personalized quiz tests passed");
}

run();
