import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const { authHandler, rateLimit } = vi.hoisted(() => ({ authHandler: vi.fn(), rateLimit: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ handler: authHandler }) }));
vi.mock("@/lib/rate-limit", () => ({ rateLimitAuth: rateLimit }));

function formRequest(action: string, email?: string) {
  return new Request(`https://example.com/api/auth/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

describe("authentication during unavailable account email delivery", () => {
  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    vi.stubEnv("VIGILENS_TEST_OUTBOX", "");
    authHandler.mockReset();
    rateLimit.mockReset();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("still sends password sign-in to Better Auth", async () => {
    const request = formRequest("sign-in/email");
    authHandler.mockResolvedValueOnce(Response.json({ user: { id: "fixture" } }));

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(rateLimit).toHaveBeenCalledWith(request, "sign-in/email");
    expect(authHandler).toHaveBeenCalledWith(request);
  });

  it.each(["sign-up/email", "send-verification-email", "request-password-reset"])(
    "rejects %s before handing off an email-dependent request",
    async (action) => {
      const request = formRequest(action);
      const response = await POST(request);

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "Account email delivery is temporarily unavailable." });
      expect(rateLimit).toHaveBeenCalledWith(request, action);
      expect(authHandler).not.toHaveBeenCalled();
    },
  );
});

describe("Resend sandbox recipient", () => {
  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "sandbox-fixture");
    vi.stubEnv("RESEND_FROM_EMAIL", "onboarding@resend.dev");
    vi.stubEnv("RESEND_TEST_RECIPIENT", "owner@example.com");
    vi.stubEnv("VIGILENS_TEST_OUTBOX", "");
    authHandler.mockReset();
    rateLimit.mockReset();
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each(["sign-up/email", "send-verification-email", "request-password-reset"])(
    "keeps %s away from other inboxes",
    async (action) => {
      const response = await POST(formRequest(action, "other@example.com"));
      expect(response.status).toBe(403);
      expect(authHandler).not.toHaveBeenCalled();
    },
  );

  it("forwards the approved inbox without consuming Better Auth's request body", async () => {
    authHandler.mockImplementationOnce(async (request: Request) => Response.json(await request.json()));
    const response = await POST(formRequest("sign-up/email", "Owner@example.com"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: "Owner@example.com" });
  });

  it("requires a recipient in sandbox mode and allows ordinary verified senders", async () => {
    vi.stubEnv("RESEND_TEST_RECIPIENT", "");
    expect((await POST(formRequest("sign-up/email", "other@example.com"))).status).toBe(503);
    expect(authHandler).not.toHaveBeenCalled();

    vi.stubEnv("RESEND_FROM_EMAIL", "accounts@example.com");
    authHandler.mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect((await POST(formRequest("sign-up/email", "other@example.com"))).status).toBe(200);
  });
});
