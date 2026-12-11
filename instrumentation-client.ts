import { init } from "@sentry/nextjs";
import { sentryOptions } from "./lib/sentry-options";

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  init({ ...sentryOptions, dsn: process.env.NEXT_PUBLIC_SENTRY_DSN });
}
