import "server-only";
import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { ActionError } from "@/lib/errors";

const policies = {
  signIn: Ratelimit.slidingWindow(15, "5 m"),
  email: Ratelimit.slidingWindow(10, "10 m"),
  newIssue: Ratelimit.slidingWindow(14, "1 h"),
  comment: Ratelimit.slidingWindow(30, "1 m"),
};
const authPaths: Record<string, "signIn" | "email"> = {
  "sign-in/email": "signIn",
  "sign-up/email": "email",
  "send-verification-email": "email",
  "request-password-reset": "email",
};
type Policy = keyof typeof policies;
const limiters = new Map<Policy, Ratelimit>();

export async function enforceRateLimit(policy: Policy, identifier: string) {
  let limiter = limiters.get(policy);
  if (!limiter) {
    const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    if (!url || !token) {
      if (process.env.NODE_ENV === "development" && !url && !token) return;
      throw new Error("Rate limiting is unavailable.");
    }
    limiter = new Ratelimit({
      redis: new Redis({ url, token }),
      limiter: policies[policy],
      prefix: `vigilens:${process.env.VERCEL_ENV || "development"}:${policy}`,
      timeout: 2_500,
      analytics: false,
    });
    limiters.set(policy, limiter);
  }
  const bucket = createHash("sha256").update(identifier).digest("base64url");
  const result = await limiter.limit(bucket);
  if (result.reason === "timeout") throw new Error("Rate limiting is unavailable.");
  if (!result.success) throw new ActionError(429, "Too many requests. Try again shortly.");
}

export async function rateLimitAuth(request: Request) {
  const path = new URL(request.url).pathname.replace(/^\/api\/auth\//, "").replace(/\/$/, "");
  if (!Object.hasOwn(authPaths, path)) return;
  const ip = request.headers.get("x-vercel-forwarded-for")?.split(",", 1)[0]?.trim() || "unavailable";
  await enforceRateLimit(authPaths[path], ip);
}
