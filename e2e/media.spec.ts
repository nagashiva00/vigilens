import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const origin = process.env.PLAYWRIGHT_TEST_BASE_URL || "http://localhost:3000";
const local = new URL(origin).hostname === "localhost";
const password = local ? process.env.VIGILENS_SEED_PASSWORD : process.env.E2E_SEED_PASSWORD;
const enabled = local ? process.env.CLOUDINARY_API_SECRET : process.env.E2E_MEDIA_ENABLED === "1";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBYQAAAAASUVORK5CYII=", "base64");

async function signIn(page: Page, role: "admin" | "member") {
  await page.goto("/login?next=%2Fprofile");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(`${role}@vigilens.example`);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible({ timeout: 60_000 });
}

test("verified photos respect issue visibility and old attachment links", async ({ page, browser }) => {
  test.setTimeout(300_000);
  test.skip(!password || !enabled, "An isolated Cloudinary integration and synthetic accounts are required.");
  const member = await browser.newPage({ baseURL: origin });
  try {
    await signIn(page, "admin");
    await signIn(member, "member");
    const community = "/communities/seed-vigilens-community";
    const title = `Private photo QA ${randomUUID().slice(0, 8)}`;
    await page.goto(`${community}/report`);
    await page.getByRole("textbox", { name: "Description", exact: true }).fill(title);
    await page.getByRole("textbox", { name: "Location", exact: true }).fill("Cedar Court");
    await page.getByRole("radio", { name: "Minor", exact: true }).check();
    const providerHost = "api.cloudinary.com";
    const network: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).hostname === providerHost) network.push("Cloudinary request started");
    });
    page.on("requestfailed", (request) => {
      if (new URL(request.url()).hostname === providerHost) network.push(request.failure()?.errorText ?? "Cloudinary request failed");
    });
    const receipt = page.waitForResponse((response) => new URL(response.url()).hostname === providerHost && response.request().method() === "POST", { timeout: 60_000 })
      .catch(() => { throw new Error(network.join(". ") || "The page never sent the direct Cloudinary request."); });
    await page.getByLabel("Add photo", { exact: true }).setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });
    expect((await receipt).ok()).toBe(true);
    await expect(page.getByText("synthetic.png", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Post issue", exact: true }).click();
    const image = page.getByRole("img", { name: "Issue photo 1", exact: true });
    await expect(image).toBeVisible();
    const original = (await page.getByRole("link", { name: "Open issue photo 1", exact: true }).getAttribute("href"))!;
    const thumbnail = (await image.getAttribute("src"))!;
    for (const path of [original, thumbnail]) {
      expect((await member.request.get(path)).status()).toBe(200);
      const guest = await browser.newContext({ baseURL: origin });
      try { expect((await guest.request.get(path)).status()).toBe(401); } finally { await guest.close(); }
    }

    await member.goto(page.url());
    await member.getByText("Issue options", { exact: true }).click();
    await member.getByRole("combobox", { name: "Report this issue" }).selectOption("IRRELEVANT");
    await member.getByRole("button", { name: "Report issue", exact: true }).click();
    await expect(member.getByRole("combobox", { name: "Report this issue" })).toHaveValue("");
    await page.goto(`${community}/info`);
    const report = page.getByRole("article").filter({ hasText: title });
    await report.getByRole("button", { name: "Hide issue", exact: true }).click();
    await expect(report).toHaveCount(0);
    for (const path of [original, thumbnail]) {
      expect((await member.request.get(path)).status()).toBe(404);
      expect((await page.request.get(path)).status()).toBe(200);
    }
  } finally { await member.close(); }
});
