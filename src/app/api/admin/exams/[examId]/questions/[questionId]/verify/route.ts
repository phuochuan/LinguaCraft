import { NextResponse } from "next/server";
import { requireTeacher } from "@/lib/admin-auth";
import { isAnswerSpecValid } from "@/lib/exam/answer";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ examId: string; questionId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { examId, questionId } = await params;
  const question = await prisma.examQuestion.findFirst({
    where: { id: questionId, revision: { examId, status: { notIn: ["PUBLISHED", "SUPERSEDED"] } } },
    include: { section: { select: { type: true } }, options: true, audioCue: true, group: { include: { audioCue: true } } },
  });
  if (!question) return NextResponse.json({ error: "Câu hỏi không tồn tại" }, { status: 404 });
  if (!question.questionText?.trim() && question.questionType !== "IMAGE_CHOICE") {
    return NextResponse.json({ error: "Câu hỏi chưa có nội dung" }, { status: 400 });
  }
  if (!isAnswerSpecValid(question.questionType, question.answerSpec)) {
    return NextResponse.json({ error: "Đáp án đúng chưa hợp lệ" }, { status: 400 });
  }
  if (["SINGLE_CHOICE", "TRUE_FALSE", "IMAGE_CHOICE", "FILL_BLANK_CHOICE"].includes(question.questionType) && question.options.length < 2) {
    return NextResponse.json({ error: "Câu hỏi cần ít nhất hai lựa chọn" }, { status: 400 });
  }
  if (["SINGLE_CHOICE", "TRUE_FALSE", "IMAGE_CHOICE", "FILL_BLANK_CHOICE"].includes(question.questionType)) {
    const answer = question.answerSpec && typeof question.answerSpec === "object" && !Array.isArray(question.answerSpec)
      ? String((question.answerSpec as Record<string, unknown>).value ?? "").trim()
      : "";
    if (!question.options.some((option) => option.key === answer)) {
      return NextResponse.json({ error: "Đáp án đúng phải trùng với mã của một lựa chọn" }, { status: 400 });
    }
  }
  const cue = question.audioCue ?? question.group?.audioCue ?? null;
  if (question.section.type === "LISTENING" && !cue) {
    return NextResponse.json({ error: "Câu Listening chưa có audio boundary" }, { status: 400 });
  }
  if (cue) {
    const start = cue.verifiedStartMs ?? cue.suggestedStartMs;
    const end = cue.verifiedEndMs ?? cue.suggestedEndMs;
    if (start == null || end == null || end <= start) return NextResponse.json({ error: "Audio boundary chưa hợp lệ" }, { status: 400 });
    await prisma.examAudioCue.update({
      where: { id: cue.id },
      data: {
        verifiedStartMs: start,
        verifiedEndMs: end,
        reviewStatus: "VERIFIED",
        verifiedById: teacher.id,
        verifiedAt: new Date(),
      },
    });
  }
  await prisma.examQuestion.update({
    where: { id: question.id },
    data: { reviewStatus: "VERIFIED", verifiedById: teacher.id, verifiedAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
