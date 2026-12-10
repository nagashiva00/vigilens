import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { apiError } from "@/lib/api-errors";
import { rateLimitAuth } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const handler = toNextJsHandler((request) => getAuth().handler(request));

export const GET = handler.GET;
export async function POST(request: Request) {
  try {
    await rateLimitAuth(request);
  } catch (error) {
    return apiError(error);
  }
  return handler.POST(request);
}
