import type { ErrorEvent } from "@sentry/nextjs";
import { expect, it } from "vitest";
import { sentryOptions } from "@/lib/sentry-options";

it("keeps stack locations while stripping private request and error details", () => {
  const privateValue = "sensitive-fixture-value";
  const event: ErrorEvent = {
    type: undefined,
    release: "vigilens-build",
    user: { email: `${privateValue}@example.com` },
    request: { headers: { authorization: privateValue }, url: `https://example.com/?token=${privateValue}` },
    extra: { location: privateValue },
    exception: { values: [{
      type: "DatabaseError",
      value: privateValue,
      stacktrace: { frames: [{ filename: `app.js?token=${privateValue}`, lineno: 42, vars: { privateValue } }] },
    }] },
  };
  const cleaned = sentryOptions.beforeSend(event);
  expect(cleaned?.exception?.values?.[0].stacktrace?.frames?.[0]).toMatchObject({ filename: "app.js", lineno: 42 });
  expect(cleaned?.release).toBe("vigilens-build");
  expect(JSON.stringify(cleaned)).not.toContain(privateValue);
});
