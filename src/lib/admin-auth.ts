import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function requireTeacher() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "teacher") {
    return null;
  }

  return prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true },
  });
}
