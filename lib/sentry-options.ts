import type { ErrorEvent } from "@sentry/nextjs";

export const sentryOptions = {
  sendDefaultPii: false,
  maxBreadcrumbs: 0,
  tracesSampleRate: 0,
  beforeSend(event: ErrorEvent): ErrorEvent | null {
    const values = event.exception?.values;
    if (!values?.length) return null;
    return {
      type: event.type,
      event_id: event.event_id,
      timestamp: event.timestamp,
      platform: event.platform,
      release: event.release,
      environment: event.environment,
      debug_meta: event.debug_meta,
      exception: { values: values.map(({ type, stacktrace, mechanism }) => ({
        type: type && /^(?:[A-Z][a-zA-Z0-9]+)?Error$/.test(type) ? type : "Error",
        value: "Unexpected Vigilens error",
        mechanism: mechanism && { type: mechanism.type, handled: mechanism.handled },
        stacktrace: stacktrace && { frames: stacktrace.frames?.map(({ filename, abs_path, function: name, lineno, colno, in_app }) => ({
          filename: filename?.split(/[?#]/, 1)[0], abs_path: abs_path?.split(/[?#]/, 1)[0], function: name, lineno, colno, in_app,
        })) },
      })) },
    };
  },
} as const;
