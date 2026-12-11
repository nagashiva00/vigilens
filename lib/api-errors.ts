import "server-only";
import { captureException } from "@sentry/nextjs";
import { ZodError } from "zod";
import { ActionError } from "@/lib/errors";
import { authEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

export const privateHeaders = { "Cache-Control": "private, no-store", "Cross-Origin-Resource-Policy": "same-origin" };

export function assertSameOrigin(request: Request) {
  const origin = new URL(authEnv().BETTER_AUTH_URL).origin;
  if (request.headers.get("origin") !== origin) throw new ActionError(403, "This request must come from Vigilens.");
}

export function apiError(error: unknown) {
  if (error instanceof ActionError) return Response.json({ error: error.message }, { status: error.status, headers: privateHeaders });
  if (error instanceof ZodError || error instanceof SyntaxError) {
    return Response.json({ error: "Check the submitted details." }, { status: 400, headers: privateHeaders });
  }
  logger.error({ context: "api" }, "Unexpected API failure");
  if (process.env.SENTRY_DSN) captureException(error);
  return Response.json({ error: "The request could not be completed." }, { status: 503, headers: privateHeaders });
}
