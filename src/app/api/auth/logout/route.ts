import { auth, signOut } from "@/auth";
import { closeUserLoginSession } from "@/lib/user-login-session";

export async function GET() {
  const session = await auth();
  if (session?.user?.id && session.loginSessionId) {
    await closeUserLoginSession(session.loginSessionId, session.user.id);
  }
  await signOut({ redirect: false });
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/login",
      "Cache-Control": "no-store",
    },
  });
}
