import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  AUTH_SESSION_MAX_AGE_SECONDS,
  createUserLoginSession,
  validateAndTouchUserLoginSession,
} from "@/lib/user-login-session";

type DbAuthUser = {
  id: string;
  email: string;
  name: string;
  image: string | null;
  role: "teacher" | "student";
  passwordHash: string | null;
  enabled: boolean;
  passwordMustChange: boolean;
};

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    CredentialsProvider({
      name: "Email và mật khẩu",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Mật khẩu", type: "password" },
      },
      async authorize(credentials, request) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");

        if (!email || !password) return null;

        const [user] = await prisma.$queryRaw<DbAuthUser[]>`
          SELECT id, email, name, image, role, "passwordHash", enabled, "passwordMustChange"
          FROM users
          WHERE email = ${email}
          LIMIT 1
        `;

        if (!user?.enabled || !user.passwordHash) return null;

        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return null;

        const loginSessionId = await createUserLoginSession(user.id, request);

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
          passwordMustChange: user.passwordMustChange,
          loginSessionId,
        };
      },
    }),
  ],

  session: {
    strategy: "jwt",
    maxAge: AUTH_SESSION_MAX_AGE_SECONDS,
  },

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
        token.picture = user.image ?? null;
        token.passwordMustChange = Boolean(user.passwordMustChange);
        token.loginSessionId = user.loginSessionId;
        token.sessionInvalid = false;
      } else if (typeof token.loginSessionId === "string" && token.sub) {
        token.sessionInvalid = !(await validateAndTouchUserLoginSession(
          token.loginSessionId,
          token.sub
        ));
      }
      return token;
    },

    async session({ session, token }) {
      session.user.id = token.sub as string;
      session.user.role = token.role as "teacher" | "student";
      session.user.image = (token.picture as string | null) ?? null;
      session.user.passwordMustChange = Boolean(token.passwordMustChange);
      session.loginSessionId = typeof token.loginSessionId === "string"
        ? token.loginSessionId
        : undefined;
      session.sessionInvalid = Boolean(token.sessionInvalid);
      if (token.sessionInvalid) session.user.id = "";
      return session;
    },
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },
});
