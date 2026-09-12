// src/app/api/admin/classes/[classId]/members/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isClassActive } from "@/lib/class-active";

async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") return null;
  return prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true } });
}

// POST — teacher thêm học sinh (tìm theo email)
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;
  const { email } = await req.json();

  if (!(await isClassActive(classId))) {
    return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  }

  const student = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, xp: true } });
  if (!student) return NextResponse.json({ error: "Không tìm thấy học sinh" }, { status: 404 });

  const existing = await prisma.classMember.findUnique({
    where: { classId_userId: { classId, userId: student.id } },
  });
  if (existing) return NextResponse.json({ error: "Học sinh đã trong lớp" }, { status: 409 });

  await prisma.classMember.create({ data: { classId, userId: student.id, xpAtJoin: student.xp } });

  return NextResponse.json({ student }, { status: 201 });
}

// DELETE — xoá học sinh khỏi lớp
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ classId: string }> }
) {
  const user = await requireTeacher();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { classId } = await params;
  const body = await req.json().catch(() => null);
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";

  if (!userId) {
    return NextResponse.json({ error: "Thiếu thông tin học sinh" }, { status: 400 });
  }

  if (!(await isClassActive(classId))) {
    return NextResponse.json({ error: "Không tìm thấy lớp học" }, { status: 404 });
  }

  const result = await prisma.classMember.deleteMany({
    where: { classId, userId },
  });

  if (result.count === 0) {
    return NextResponse.json({ error: "Học sinh không còn trong lớp" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, removedUserId: userId });
}
