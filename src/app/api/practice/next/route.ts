// Kept as an authenticated compatibility endpoint for old clients.
// Personalized quizzes now have a fixed question set and do not append questions.
import { NextResponse } from "next/server";
import { auth } from "@/auth";

export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(
    { error: "Quiz hiện sử dụng bộ câu hỏi cố định. Vui lòng tạo phiên mới." },
    { status: 410 },
  );
}
