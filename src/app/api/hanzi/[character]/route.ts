import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const HAN_CHARACTER = /^\p{Script=Han}$/u;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ character: string }> },
) {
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

  const { character: requestedCharacter } = await params;
  const character = requestedCharacter.normalize("NFC");
  if (!HAN_CHARACTER.test(character)) {
    return NextResponse.json({ error: "Ký tự Hán không hợp lệ" }, { status: 400 });
  }

  try {
    const dataPath = path.join(
      /* turbopackIgnore: true */ process.cwd(),
      "node_modules",
      "hanzi-writer-data",
      `${character}.json`,
    );
    const data = await readFile(dataPath, "utf8");
    return new NextResponse(data, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch {
    return NextResponse.json({ error: "Không có dữ liệu nét cho ký tự này" }, { status: 404 });
  }
}
