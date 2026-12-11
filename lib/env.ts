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
export const mailEnv = () => parseEnv(resendSchema);

export function googleEnv() {
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = process.env;
  if (!id && !secret && process.env.NODE_ENV === "development") return undefined;
  return parseEnv(googleSchema);
}
