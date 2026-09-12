// src/app/api/admin/vocabulary/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { generateZhAudio } from "@/lib/tts";
import { HskLevel, LearningItemType, Prisma } from "@prisma/client";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { getVocabularyImageUrlMap } from "@/lib/vocabulary-images";
import { validateVocabularyImageUrls } from "@/lib/vocabulary-image-storage";
import { normalizeMediaReference, resolveMediaReferences } from "@/lib/media-storage";

type CsvRow = Record<string, string | number | null>;


async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
}

export async function GET(req: NextRequest) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const search     = searchParams.get("q")     ?? "";
  const hskLevel   = searchParams.get("hsk")   ?? "";
  const wordType   = searchParams.get("type")  ?? "";
  const contentType = searchParams.get("contentType") ?? "";
  const hasAudio   = searchParams.get("audio");
  const aiFilter   = searchParams.get("ai");    // "" | "1" | "0"
  const page       = parseInt(searchParams.get("page")  ?? "1");
  const limit      = parseInt(searchParams.get("limit") ?? "10");

  const where: Prisma.VocabularyWhereInput = {};

  if (search) {
    where.OR = [
      { hanzi:    { contains: search, mode: "insensitive" } },
      { pinyin:   { contains: search, mode: "insensitive" } },
      { hanViet:  { contains: search, mode: "insensitive" } },
      { meaningVi:{ contains: search, mode: "insensitive" } },
    ];
  }
  if (Object.values(HskLevel).includes(hskLevel as HskLevel)) {
    where.hskLevel = hskLevel as HskLevel;
  }
  if (wordType)         where.wordType  = wordType;
  if (Object.values(LearningItemType).includes(contentType as LearningItemType)) {
    where.contentType = contentType as LearningItemType;
  }
  if (hasAudio === "1") where.audioUrl  = { not: null };
  if (hasAudio === "0") where.audioUrl  = null;

  // Filter AI quiz
  if (aiFilter === "0") {
    where.aiQuestions = { none: {} };
  } else if (aiFilter === "1") {
    where.aiQuestions = { some: {} };
  }

  const [total, items] = await Promise.all([
    prisma.vocabulary.count({ where }),
    prisma.vocabulary.findMany({
      where,
      orderBy: [{ hskLevel: "asc" }, { hanzi: "asc" }],
      skip:  (page - 1) * limit,
      take:  limit,
      include: {
        _count: {
          select: { aiQuestions: true },
        },
      },
    }),
  ]);

  const imageUrlMap = await getVocabularyImageUrlMap(items.map((item) => item.id));
  const itemsWithAi = items.map(v => ({
    ...v,
    imageUrls: imageUrlMap.get(v.id) ?? [],
    aiQuestionCount: v._count.aiQuestions,
  }));

  return NextResponse.json(await resolveMediaReferences({
    vocabulary: itemsWithAi,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  }));
}

export async function POST(req: NextRequest) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const {
    hanzi, pinyin, hanViet, meaningVi,
    exampleSentence, examplePinyin, exampleVi,
    audioUrl, hskLevel, contentType, wordType,
    imageUrls,
  } = body;

  if (!hanzi || !pinyin || !meaningVi || !hskLevel) {
    return NextResponse.json({ error: "Thiếu thông tin bắt buộc" }, { status: 400 });
  }

  let finalAudioUrl = normalizeMediaReference(audioUrl);

  // nếu chưa có audio mà muốn auto gen
  if (!finalAudioUrl && hanzi) {
    finalAudioUrl = await generateZhAudio(hanzi);
    console.log("gen audio")
  }


  let validatedImageUrls: string[] = [];
  try {
    validatedImageUrls = imageUrls === undefined ? [] : validateVocabularyImageUrls(imageUrls);
  } catch {
    return NextResponse.json({ error: "Danh sách ảnh không hợp lệ" }, { status: 400 });
  }

  const vocab = await prisma.vocabulary.create({
    data: {
      hanzi, pinyin,
      hanViet:         hanViet         || "",
      meaningVi,
      exampleSentence: exampleSentence || null,
      examplePinyin:   examplePinyin   || null,
      exampleVi:       exampleVi       || null,
      audioUrl:        finalAudioUrl        || null,
      hskLevel,
      contentType: Object.values(LearningItemType).includes(contentType as LearningItemType)
        ? contentType as LearningItemType
        : LearningItemType.WORD,
      wordType:        wordType        || null,
    },
  });
  if (validatedImageUrls.length > 0) {
    await prisma.$executeRaw`
      UPDATE vocabulary SET "imageUrls" = ${validatedImageUrls}::text[] WHERE id = ${vocab.id}
    `;
  }

  return NextResponse.json(
    await resolveMediaReferences({ vocab: { ...vocab, imageUrls: validatedImageUrls } }),
    { status: 201 },
  );
}


export async function PUT(req: NextRequest) {
  const user = await requireTeacher();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get("file") as File;

  if (!file) {
    return NextResponse.json({ error: "Thiếu file" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let rows: CsvRow[] = [];

  // ─── Parse file ─────────────────────────────────────────
  if (file.name.endsWith(".csv")) {
    const csv = buffer.toString("utf-8");
    const parsed = Papa.parse(csv, { header: true });
    rows = parsed.data as CsvRow[];
  } else if (file.name.match(/\.(xlsx|xls)$/)) {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json(sheet);
  } else {
    return NextResponse.json({ error: "Chỉ hỗ trợ CSV/XLSX" }, { status: 400 });
  }

  // ─── Utils ──────────────────────────────────────────────
  const normalizeRow = (row: CsvRow): CsvRow =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [
        k.trim().toLowerCase(),
        typeof v === "string" ? (v as string).trim() : v,
      ])
    );

  const mapHskLevel = (val: unknown): HskLevel | null => {
    if (!val) return null;
    const v = String(val).toUpperCase().replace(/\s/g, "");

    // cho phép nhập: 1, HSK1, hsk 1
    if (["1","HSK1"].includes(v)) return HskLevel.HSK1;
    if (["2","HSK2"].includes(v)) return HskLevel.HSK2;
    if (["3","HSK3"].includes(v)) return HskLevel.HSK3;
    if (["4","HSK4"].includes(v)) return HskLevel.HSK4;
    if (["5","HSK5"].includes(v)) return HskLevel.HSK5;
    if (["6","HSK6"].includes(v)) return HskLevel.HSK6;

    return null;
  };

  let success = 0;
  let failed = 0;

  // ─── Process rows ───────────────────────────────────────
  for (const rawRow of rows) {
    try {
      const row = normalizeRow(rawRow);

      const hanzi = String(row.hanzi ?? "");
      const pinyin = String(row.pinyin ?? "");
      const meaningVi = String(row.meaningvi ?? "");

      const hanViet = row.hanviet ? String(row.hanviet) : "";
      const exampleSentence = row.examplesentence ? String(row.examplesentence) : null;
      const examplePinyin = row.examplepinyin ? String(row.examplepinyin) : null;
      const exampleVi = row.examplevi ? String(row.examplevi) : null;
      const wordType = row.wordtype ? String(row.wordtype) : null;

      const hskLevel = mapHskLevel(row.hsklevel);

      // ❗ validate
      if (!hanzi || !pinyin || !meaningVi || !hskLevel) {
        failed++;
        continue;
      }

      // 🔊 audio
      let finalAudioUrl = normalizeMediaReference(row.audiourl ? String(row.audiourl) : null);
      if (!finalAudioUrl) {
        try {
          finalAudioUrl = await generateZhAudio(hanzi);
        } catch (e) {
          console.error("audio error:", e);
        }
      }

      await prisma.vocabulary.create({
        data: {
          hanzi:       hanzi!,
          pinyin:      pinyin!,
          meaningVi:   meaningVi!,
          hanViet,
          exampleSentence: exampleSentence ?? undefined,
          examplePinyin:  examplePinyin  ?? undefined,
          exampleVi:      exampleVi      ?? undefined,
          audioUrl:    finalAudioUrl ?? undefined,
          hskLevel,
          wordType:    wordType ?? undefined,
        },
      });

      success++;
    } catch (err) {
      console.error("row error:", err);
      failed++;
    }
  }

  return NextResponse.json({
    message: "Import xong",
    success,
    failed,
    total: rows.length,
  });
}
