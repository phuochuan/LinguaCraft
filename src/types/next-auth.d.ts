import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    role: "teacher" | "student";
    passwordMustChange?: boolean;
    loginSessionId?: string;
  }

  interface Session {
    user: {
      id: string;
      role: "teacher" | "student";
      passwordMustChange?: boolean;
    } & DefaultSession["user"];
    loginSessionId?: string;
    sessionInvalid?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role: "teacher" | "student";
    picture: string | null;
    passwordMustChange?: boolean;
    loginSessionId?: string;
    sessionInvalid?: boolean;
  }
}
