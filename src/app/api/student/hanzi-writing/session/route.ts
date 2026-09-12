import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { addXP } from "@/lib/xp";

const SESSION_SIZE = 20;
const HAN_CHARACTER = /\p{Script=Han}/u;

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
  if (!dbUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const reviewedWords = await prisma.userVocabulary.findMany({
    where: {
      userId: dbUser.id,
      OR: [
        { timesCorrect: { gt: 0 } },
        { timesWrong: { gt: 0 } },
      ],
      vocabulary: { contentType: "WORD" },
    },
    select: {
      vocabularyId: true,
      vocabulary: {
        select: { hanzi: true, pinyin: true, meaningVi: true },
      },
    },
  });

  const eligible = shuffle(reviewedWords).map((record) => ({
    vocabularyId: record.vocabularyId,
    sourceHanzi: record.vocabulary.hanzi,
    characters: Array.from(record.vocabulary.hanzi).filter((character) => HAN_CHARACTER.test(character)),
    pinyin: record.vocabulary.pinyin,
    meaningVi: record.vocabulary.meaningVi,
  })).filter((item) => item.characters.length > 0);

  const items = eligible.slice(0, SESSION_SIZE);
  const writingResults = items.flatMap((item) => item.characters.map((character, characterIndex) => ({
    character,
    characterIndex,
    vocabularyId: item.vocabularyId,
    completed: false,
    mistakes: null,
    xpEarned: 0,
  })));
  const writingSession = items.length > 0 ? await prisma.quizSession.create({
    data: {
      userId: dbUser.id,
      mode: "writing",
      source: "hanzi-writing",
      totalQ: writingResults.length,
      results: writingResults,
    },
    select: { id: true },
  }) : null;

  return NextResponse.json({
    sessionId: writingSession?.id ?? null,
    items,
    eligibleCount: eligible.length,
    sessionSize: Math.min(SESSION_SIZE, eligible.length),
  });
}

type WritingResult = {
  character: string;
  characterIndex: number;
  vocabularyId: string;
  completed: boolean;
  mistakes: number | null;
  xpEarned: number;
};

function parseWritingResults(value: unknown): WritingResult[] | null {
  if (!Array.isArray(value)) return null;
  const results = value.filter((item): item is WritingResult => Boolean(
    item && typeof item === "object"
      && typeof (item as WritingResult).character === "string"
      && Number.isInteger((item as WritingResult).characterIndex)
      && typeof (item as WritingResult).vocabularyId === "string"
      && typeof (item as WritingResult).completed === "boolean"
      && typeof (item as WritingResult).xpEarned === "number",
  ));
  return results.length === value.length ? results : null;
}

export async function POST(request: NextRequest) {
  const authSession = await auth();
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = authSession.user.id;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  const { sessionId, character, characterIndex, vocabularyId, mistakes } = body as Record<string, unknown>;
  if (typeof sessionId !== "string" || typeof character !== "string" || typeof vocabularyId !== "string"
    || !Number.isInteger(characterIndex) || (characterIndex as number) < 0
    || !Number.isInteger(mistakes) || (mistakes as number) < 0 || (mistakes as number) > 1_000) {
    return NextResponse.json({ error: "Kết quả luyện viết không hợp lệ" }, { status: 400 });
  }

  const result = await prisma.$transaction(async (tx) => {
    const writingSession = await tx.quizSession.findFirst({
      where: { id: sessionId, userId, mode: "writing", source: "hanzi-writing" },
      select: { id: true, correctQ: true, results: true },
    });
    if (!writingSession) return { status: "missing" as const };

    const storedResults = parseWritingResults(writingSession.results);
    if (!storedResults) return { status: "invalid" as const };
    const resultIndex = storedResults.findIndex((item) => item.character === character
      && item.characterIndex === characterIndex && item.vocabularyId === vocabularyId);
    if (resultIndex < 0) return { status: "invalid" as const };
    if (storedResults[resultIndex].completed) {
      return { status: "already" as const, xpEarned: storedResults[resultIndex].xpEarned };
    }

    const xpEarned = (mistakes as number) <= 3 ? 2 : 1;
    storedResults[resultIndex] = {
      ...storedResults[resultIndex],
      completed: true,
      mistakes: mistakes as number,
      xpEarned,
    };
    const claimed = await tx.quizSession.updateMany({
      where: { id: writingSession.id, correctQ: writingSession.correctQ },
      data: {
        correctQ: { increment: 1 },
        xpEarned: { increment: xpEarned },
        results: storedResults,
      },
    });
    if (claimed.count !== 1) return { status: "retry" as const };
    const newXP = await addXP(tx, userId, xpEarned);
    return { status: "awarded" as const, xpEarned, newXP };
  }, { timeout: 15_000 });

  if (result.status === "missing") return NextResponse.json({ error: "Không tìm thấy phiên luyện viết" }, { status: 404 });
  if (result.status === "invalid") return NextResponse.json({ error: "Chữ không thuộc phiên luyện viết" }, { status: 400 });
  if (result.status === "retry") return NextResponse.json({ error: "Kết quả đang được cập nhật, vui lòng thử lại" }, { status: 409 });
  return NextResponse.json(result);
}
