// src/app/api/admin/vocabulary/[vocabId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { removeVocabularyLibraryImages, validateVocabularyImageUrls } from "@/lib/vocabulary-image-storage";
import { getVocabularyImageUrlMap } from "@/lib/vocabulary-images";
import { normalizeMediaReference, resolveMediaReferences } from "@/lib/media-storage";
import { LearningItemType } from "@prisma/client";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id) return null;
  if (session.user.role !== "teacher") return null;
  return await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ vocabId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { vocabId } = await params;
  const body = await req.json();
  let nextImageUrls: string[] | undefined;
  let previousImageUrls: string[] = [];
  if (body.imageUrls !== undefined) {
    try {
      nextImageUrls = validateVocabularyImageUrls(body.imageUrls);
    } catch {
      return NextResponse.json({ error: "Danh sách ảnh không hợp lệ" }, { status: 400 });
    }
    previousImageUrls = (await getVocabularyImageUrlMap([vocabId])).get(vocabId) ?? [];
  }

  const vocab = await prisma.vocabulary.update({
    where: { id: vocabId },
    data: {
      ...(body.hanzi           !== undefined && { hanzi: body.hanzi }),
      ...(body.pinyin          !== undefined && { pinyin: body.pinyin }),
      ...(body.hanViet         !== undefined && { hanViet: body.hanViet }),
      ...(body.meaningVi       !== undefined && { meaningVi: body.meaningVi }),
      ...(body.exampleSentence !== undefined && { exampleSentence: body.exampleSentence }),
      ...(body.exampleVi       !== undefined && { exampleVi: body.exampleVi }),
      ...(body.audioUrl        !== undefined && { audioUrl: normalizeMediaReference(body.audioUrl) }),
      ...(body.hskLevel        !== undefined && { hskLevel: body.hskLevel }),
      ...(body.contentType !== undefined && Object.values(LearningItemType).includes(body.contentType as LearningItemType)
        && { contentType: body.contentType as LearningItemType }),
      ...(body.wordType        !== undefined && { wordType: body.wordType }),
    },
  });
  if (nextImageUrls) {
    await prisma.$executeRaw`
      UPDATE vocabulary SET "imageUrls" = ${nextImageUrls}::text[] WHERE id = ${vocabId}
    `;
    await removeVocabularyLibraryImages(
      previousImageUrls.filter((url) => !nextImageUrls.includes(url)),
    );
  }

  return NextResponse.json(await resolveMediaReferences({
    vocab: { ...vocab, imageUrls: nextImageUrls ?? previousImageUrls },
  }));
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ vocabId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { vocabId } = await params;
  const imageUrls = (await getVocabularyImageUrlMap([vocabId])).get(vocabId) ?? [];
  await prisma.vocabulary.delete({ where: { id: vocabId } });
  await removeVocabularyLibraryImages(imageUrls);

  return NextResponse.json({ ok: true });
}
