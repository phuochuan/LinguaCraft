import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireTeacher } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { s3Service } from "@/lib/s3-service";
import { safeFilename } from "@/lib/exam/util";

export const runtime = "nodejs";

const MAX_PDF_BYTES = 30 * 1024 * 1024;
const MAX_AUDIO_BYTES = 100 * 1024 * 1024;

const intentSchema = z.object({
  revisionId: z.string().min(1),
  kind: z.enum(["SOURCE_PDF", "SOURCE_AUDIO"]),
  filename: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(100),
  sizeBytes: z.number().int().positive(),
});

const PDF_TYPES = new Set(["application/pdf"]);
const AUDIO_TYPES = new Set(["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/mp4", "audio/x-m4a", "audio/m4a"]);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ examId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId } = await params;

  let input: z.infer<typeof intentSchema>;
  try {
    input = intentSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Thông tin file không hợp lệ" }, { status: 400 });
  }

  const revision = await prisma.examRevision.findFirst({
    where: { id: input.revisionId, examId, exam: { createdById: teacher.id }, status: "UPLOADING" },
  });
  if (!revision) return NextResponse.json({ error: "Draft exam không tồn tại hoặc không còn nhận upload" }, { status: 404 });

  const isPdf = input.kind === "SOURCE_PDF";
  const allowedTypes = isPdf ? PDF_TYPES : AUDIO_TYPES;
  const maxBytes = isPdf ? MAX_PDF_BYTES : MAX_AUDIO_BYTES;
  const filename = safeFilename(input.filename);
  const extension = filename.toLowerCase().match(/\.[a-z0-9]+$/u)?.[0] ?? "";
  const validExtension = isPdf ? extension === ".pdf" : [".mp3", ".wav", ".m4a"].includes(extension);
  if (!validExtension || !allowedTypes.has(input.mimeType)) {
    return NextResponse.json({ error: isPdf ? "Chỉ hỗ trợ file PDF" : "Định dạng audio không được hỗ trợ" }, { status: 415 });
  }
  if (input.sizeBytes > maxBytes) {
    return NextResponse.json({ error: `File vượt quá giới hạn ${Math.round(maxBytes / 1024 / 1024)} MB` }, { status: 413 });
  }

  const assetId = randomUUID();
  const objectKey = isPdf
    ? `exams/${examId}/sources/pdf/${assetId}/original.pdf`
    : `exams/${examId}/sources/audio/${assetId}/original${extension}`;

  await prisma.examAsset.create({
    data: {
      id: assetId,
      examId,
      revisionId: revision.id,
      kind: input.kind,
      status: "UPLOADING",
      objectKey,
      originalFilename: filename,
      mimeType: input.mimeType,
      sizeBytes: BigInt(input.sizeBytes),
    },
  });

  try {
    const uploadUrl = await s3Service.getPresignedUploadUrl({
      key: objectKey,
      contentType: input.mimeType,
      cacheControl: "private, no-store",
    });
    return NextResponse.json({ assetId, objectKey, uploadUrl, headers: { "Content-Type": input.mimeType, "Cache-Control": "private, no-store", "If-None-Match": "*" } });
  } catch (error) {
    await prisma.examAsset.update({ where: { id: assetId }, data: { status: "FAILED" } }).catch(() => undefined);
    console.error("[exam-upload] Cannot create upload URL", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Không thể chuẩn bị upload lên S3" }, { status: 503 });
  }
}
