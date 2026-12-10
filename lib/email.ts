import "server-only";
import { mailEnv } from "@/lib/env";

export async function sendAccountEmail(to: string, link: string, purpose: "verify" | "reset") {
  const env = mailEnv();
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
