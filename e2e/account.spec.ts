import { createHash, randomUUID } from "node:crypto";
import { readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const origin = process.env.PLAYWRIGHT_TEST_BASE_URL || "http://localhost:3000";
const outbox = process.env.VIGILENS_TEST_OUTBOX;

async function enterCredentials(page: Page, email: string, password: string) {
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
}

async function openEmail(page: Page, recipient: string, purpose: "verify" | "reset") {
  const hash = createHash("sha256").update(recipient).digest("hex");
  const message = join(outbox!, `${hash}-${purpose}.txt`);
  let path = "";
  await expect.poll(async () => {
    try {
      const url = new URL(await readFile(message, "utf8"));
      if (url.origin !== new URL(origin).origin) return false;
      path = url.pathname + url.search;
      return true;
    } catch { return false; }
  }).toBe(true);
  await page.goto(path);
  await unlink(message);
}

test("verified registration, scoped return path, and password reset revoke both sessions", async ({ page, browser }) => {
  test.skip(!outbox || new URL(origin).hostname !== "localhost", "The local synthetic mail outbox is required.");
  const email = `qa-${randomUUID()}@vigilens.example`;
  const password = randomUUID();
  const replacement = randomUUID();

  await page.goto("/signup");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Vigilens Test Member");
  await enterCredentials(page, email, password);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByText("Check your inbox for a link to verify your email.")).toBeVisible();
  await page.goto("/login");
  await enterCredentials(page, email, password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Verify your email before signing in." })).toBeVisible();
  await openEmail(page, email, "verify");
  await expect(page.getByText("You can now sign in with your verified email.")).toBeVisible();
  await enterCredentials(page, email, password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();

  const other = await browser.newPage({ baseURL: origin });
  const recovery = await browser.newPage({ baseURL: origin });
  try {
    await other.goto("/settings");
    await expect(other).toHaveURL(/\/login\?next=%2Fsettings$/);
    await enterCredentials(other, email, password);
    await other.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(other).toHaveURL(/\/settings$/);

    await recovery.goto("/forgot-password");
    await recovery.getByRole("textbox", { name: "Email", exact: true }).fill(email);
    await recovery.getByRole("button", { name: "Send reset link", exact: true }).click();
    await expect(recovery.getByRole("status").filter({ hasText: "If an account exists for that address" })).toBeVisible();
    await openEmail(recovery, email, "reset");
    await recovery.getByLabel("New password", { exact: true }).fill(replacement);
    await recovery.getByRole("button", { name: "Update password", exact: true }).click();
    await expect(recovery.getByText("Password updated. Sign in with your new password.")).toBeVisible();
    await Promise.all([page.reload(), other.reload()]);
    await Promise.all([page, other].map((session) => expect(session.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible()));

    await enterCredentials(recovery, email, replacement);
    await recovery.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(recovery.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  } finally {
    await Promise.all([other.close(), recovery.close()]);
  }
});
