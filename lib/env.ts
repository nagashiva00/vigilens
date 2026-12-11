import "server-only";
import { z } from "zod";

const databaseSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
});

const sessionSchema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }).refine((value) => {
    const url = new URL(value);
    return (
      !url.username && !url.password && url.pathname === "/" &&
      !url.search && !url.hash &&
      (url.protocol === "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    );
  }),
});

const googleSchema = z.object({
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
});

const resendSchema = z.object({
  RESEND_API_KEY: z.string().min(1),
  RESEND_FROM_EMAIL: z.email(),
  RESEND_TEST_RECIPIENT: z.email().optional(),
}).refine(({ RESEND_FROM_EMAIL, RESEND_TEST_RECIPIENT }) => {
  return !RESEND_FROM_EMAIL.toLowerCase().endsWith("@resend.dev") || !!RESEND_TEST_RECIPIENT;
}, {
  path: ["RESEND_TEST_RECIPIENT"],
});

function parseEnv<T>(schema: z.ZodType<T>, values: Record<string, string | undefined> = process.env): T {
  const result = schema.safeParse(values);
  if (!result.success) {
    const keys = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Missing or invalid environment variables: ${keys.join(", ")}`);
  }
  return result.data;
}

export const databaseEnv = () => parseEnv(databaseSchema);
export function authEnv() {
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL, VERCEL_ENV, VERCEL_URL } = process.env;
  const previewOrigin = VERCEL_ENV === "preview" && VERCEL_URL ? `https://${VERCEL_URL}` : undefined;
  return parseEnv(sessionSchema, { BETTER_AUTH_SECRET, BETTER_AUTH_URL: BETTER_AUTH_URL || previewOrigin });
}
export const isAccountEmailTest = () => Boolean(process.env.RESEND_TEST_RECIPIENT?.trim());

export function mailEnv() {
  const { RESEND_API_KEY, RESEND_FROM_EMAIL, RESEND_TEST_RECIPIENT } = process.env;
  return parseEnv(resendSchema, { RESEND_API_KEY, RESEND_FROM_EMAIL, RESEND_TEST_RECIPIENT: RESEND_TEST_RECIPIENT?.trim() || undefined });
}

export function googleEnv() {
  const result = googleSchema.safeParse(process.env);
  return result.success ? result.data : undefined;
}
