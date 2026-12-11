import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { after } from "next/server";
import { authEnv, googleEnv, mailEnv } from "@/lib/env";
import { getPrisma } from "@/lib/prisma";
import { sendAccountEmail } from "@/lib/email";
import { logger } from "@/lib/logger";

function createAuth() {
  const env = authEnv();
  const google = googleEnv();
  if (process.env.NODE_ENV === "production") mailEnv();
  return betterAuth({
    appName: "Vigilens",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: prismaAdapter(getPrisma(), { provider: "postgresql" }),
    session: { cookieCache: { enabled: false } },
    logger: {
      level: "error",
      log: () => logger.error({ context: "auth" }, "Authentication service failure"),
    },
    advanced: {
      backgroundTasks: { handler: (task) => after(task) },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => sendAccountEmail(user.email, url, "reset"),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendVerificationEmail: ({ user, url }) => sendAccountEmail(user.email, url, "verify"),
    },
    socialProviders: google ? {
      google: {
        clientId: google.GOOGLE_CLIENT_ID,
        clientSecret: google.GOOGLE_CLIENT_SECRET,
        requireEmailVerification: true,
      },
    } : undefined,
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  return (auth ??= createAuth());
}
