import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true } });
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ classId: string }> },
) {
  const teacher = await requireTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;
  const closedAt = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.class.updateMany({
      where: { id: classId, isActive: true },
      data: { isActive: false, closedAt },
    });
    if (claimed.count !== 1) return null;

    const members = await tx.classMember.findMany({
      where: { classId },
      select: { id: true, user: { select: { xp: true } } },
    });
    await Promise.all(members.map((member) => tx.classMember.update({
      where: { id: member.id },
      data: { xpAtClose: member.user.xp },
    })));

    return { memberCount: members.length };
  });

  if (!result) {
    const existing = await prisma.class.findUnique({ where: { id: classId }, select: { id: true } });
    return NextResponse.json(
      { error: existing ? "Lớp học đã được đóng" : "Không tìm thấy lớp học" },
      { status: existing ? 409 : 404 },
    );
  }

  return NextResponse.json({ ok: true, closedAt, memberCount: result.memberCount });
}
