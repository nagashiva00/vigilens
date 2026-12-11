import type { Instrumentation } from "next";

export async function register() {
  if (!process.env.SENTRY_DSN) return;
  const [{ init }, { sentryOptions }] = await Promise.all([import("@sentry/nextjs"), import("./lib/sentry-options")]);
  init({ ...sentryOptions, dsn: process.env.SENTRY_DSN });
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logger } = await import("./lib/logger");
    logger.error({ context: "request", route: context.routePath }, "Unexpected request failure");
  }
  if (process.env.SENTRY_DSN) {
    const { captureRequestError } = await import("@sentry/nextjs");
    captureRequestError(error, request, context);
  }
};
