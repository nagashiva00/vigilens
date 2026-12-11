import "server-only";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { authEnv, mailEnv } from "@/lib/env";
import { ActionError } from "@/lib/errors";

function localEmailOutbox() {
  return process.env.NODE_ENV === "development" && !process.env.VERCEL && process.env.VIGILENS_TEST_OUTBOX;
}

function requireAllowedRecipient(to: unknown, testRecipient: string) {
  if (typeof to !== "string" || to.trim().toLowerCase() !== testRecipient.toLowerCase()) {
    throw new ActionError(403, "Email signup and password reset are available only to the test account.");
  }
}

export async function requireAccountEmailDelivery(request: Request) {
  if (localEmailOutbox()) return;
  let testRecipient: string | undefined;
  try {
    testRecipient = mailEnv().RESEND_TEST_RECIPIENT;
  } catch {
    throw new ActionError(503, "Account email delivery is temporarily unavailable.");
  }
  if (testRecipient) {
    const body: unknown = await request.clone().json();
    const to = body && typeof body === "object" && "email" in body ? body.email : undefined;
    requireAllowedRecipient(to, testRecipient);
  }
}

export async function sendAccountEmail(to: string, link: string, purpose: "verify" | "reset") {
  const localOutbox = localEmailOutbox();
  if (localOutbox) {
    const origin = new URL(authEnv().BETTER_AUTH_URL);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) || new URL(link).origin !== origin.origin || !to.endsWith("@vigilens.example")) {
      throw new Error("The local email outbox accepts only synthetic Vigilens accounts on loopback.");
    }
    const recipient = createHash("sha256").update(to).digest("hex");
    await mkdir(localOutbox, { recursive: true, mode: 0o700 });
    await writeFile(join(localOutbox, `${recipient}-${purpose}.txt`), link, { mode: 0o600 });
    return;
  }
  const env = mailEnv();
  if (env.RESEND_TEST_RECIPIENT) requireAllowedRecipient(to, env.RESEND_TEST_RECIPIENT);
  const verification = purpose === "verify";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `Vigilens <${env.RESEND_FROM_EMAIL}>`,
      to: [to],
      subject: verification ? "Verify your Vigilens email" : "Reset your Vigilens password",
      text: verification
        ? `Verify your email address to finish creating your Vigilens account:\n\n${link}`
        : `Use this link to reset your Vigilens password:\n\n${link}\n\nIf you did not request a reset, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(8_000),
  }).catch(() => {
    throw new Error("Account email provider is unavailable");
  });

  if (!response.ok) throw new Error(`Account email delivery failed (${response.status})`);
}
