import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getAttemptForUser, publicAttemptPayload } from "@/lib/exam/student";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { attemptId } = await params;
  const attempt = await getAttemptForUser(attemptId, session.user.id);
  if (!attempt) return NextResponse.json({ error: "Attempt không tồn tại" }, { status: 404 });
  return NextResponse.json(await publicAttemptPayload(attempt, attempt.status === "SUBMITTED"));
}

