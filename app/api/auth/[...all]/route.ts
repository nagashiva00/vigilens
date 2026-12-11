import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { apiError } from "@/lib/api-errors";
import { requireAccountEmailDelivery } from "@/lib/email";
import { rateLimitAuth } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const handler = toNextJsHandler((request) => getAuth().handler(request));
const emailActions = new Set(["sign-up/email", "send-verification-email", "request-password-reset"]);

export const GET = handler.GET;
export async function POST(request: Request) {
  try {
    const action = new URL(request.url).pathname.replace(/^\/api\/auth\//, "").replace(/\/$/, "");
    await rateLimitAuth(request, action);
    if (emailActions.has(action)) await requireAccountEmailDelivery(request);
  } catch (error) {
    return apiError(error);
  }
  return handler.POST(request);
}
