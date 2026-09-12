// src/app/api/admin/assignments/[assignmentId]/grade/[submissionId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { sendPushNotification } from "@/lib/firebase-admin";
import { addXP } from "@/lib/xp";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true } });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ assignmentId: string; submissionId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { submissionId } = await params;
  const { passed, score, comment, reassign } = await req.json();
  const passedValue = Boolean(passed);
  const scoreValue = score === undefined || score === null ? (passedValue ? 10 : 5) : Number(score);

  if (!Number.isFinite(scoreValue) || scoreValue < 0 || scoreValue > 10) {
    return NextResponse.json({ error: "Score must be a number from 0 to 10" }, { status: 400 });
  }

  const normalizedScore = scoreValue;

  // Lấy submission
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: { assignment: { select: { xpReward: true } } },
  });
  if (!submission) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Xoá grade cũ nếu có
  await prisma.grade.deleteMany({ where: { submissionId } });

  // Tạo grade mới
  const grade = await prisma.grade.create({
    data: {
      submission: { connect: { id: submissionId } }, 
      teacher: { connect: { id: user.id } }, 
      passed:    passedValue,
      score:     normalizedScore,
      comment:   comment ?? null,
      reassign:  reassign ?? false,
      scores: {},
      totalScore: normalizedScore * 10,
    },
  });

  // Cập nhật status submission
  const newStatus = reassign ? "SUBMITTED" : "GRADED";
  await prisma.submission.update({
    where: { id: submissionId },
    data: { status: newStatus, finalScore: normalizedScore },
  });

  // Chỉ trao XP một lần, kể cả giáo viên chấm/sửa kết quả nhiều lần.
  if (passedValue && submission.assignment.xpReward) {
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.submission.updateMany({
        where: { id: submissionId, xpAwardedAt: null },
        data: { xpAwardedAt: new Date() },
      });
      if (claimed.count === 1) {
        await addXP(tx, submission.userId, submission.assignment.xpReward);
      }
    });
  }

  // Tạo notification cho student
  const notification = await prisma.notification.create({
    data: {
      userId:  submission.userId,
      type:    "GRADE",
      title:   passedValue ? "Bài tập đã được chấm: Đạt ✓" : "Bài tập đã được chấm: Không đạt",
      body:    comment ?? (passedValue ? "Chúc mừng! Bạn đã hoàn thành bài tập." : "Bài tập chưa đạt. Hãy xem nhận xét của giáo viên."), // ← đổi message → body
      read:    false,
    },
  });
  void sendPushNotification({
    userId: submission.userId,
    title: notification.title,
    body: notification.body,
    link: notification.link,
  }).catch((error) => console.error("[push-notification]", error));

  return NextResponse.json({ grade });
}
