import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const NICKNAME_PATTERN = /^[\p{L}\p{N}_. -]+$/u;

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || !(typeof body.nickname === "string" || body.nickname === null)) {
    return NextResponse.json({ error: "Bạn kiểm tra lại thông tin nickname giúp chúng mình nhé." }, { status: 400 });
  }

  if (body.nickname === null) {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { leaderboardNickname: null },
    });
    return NextResponse.json({ ok: true, nickname: null });
  }

  const nickname = body.nickname.trim();
  const nicknameLength = Array.from(nickname).length;
  if (nicknameLength < 2 || nicknameLength > 24 || !NICKNAME_PATTERN.test(nickname)) {
    return NextResponse.json(
      { error: "Nickname cần từ 2–24 ký tự và chỉ gồm chữ, số, khoảng trắng, dấu chấm, gạch ngang hoặc gạch dưới" },
      { status: 400 },
    );
  }

  const duplicate = await prisma.user.findFirst({
    where: {
      id: { not: session.user.id },
      leaderboardNickname: { equals: nickname, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (duplicate) {
    return NextResponse.json({ error: "Nickname này đã được sử dụng" }, { status: 409 });
  }

  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        leaderboardNickname: nickname,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Nickname này đã được sử dụng" }, { status: 409 });
    }
    throw error;
  }

  return NextResponse.json({ ok: true, nickname });
}
