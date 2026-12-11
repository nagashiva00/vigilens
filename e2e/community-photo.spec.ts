import { expect } from "@playwright/test";
import { test } from "./fixtures";

const origin = process.env.PLAYWRIGHT_TEST_BASE_URL || "http://localhost:3000";
const local = new URL(origin).hostname === "localhost";
const password = local ? process.env.VIGILENS_SEED_PASSWORD : process.env.E2E_SEED_PASSWORD;
const enabled = local ? process.env.CLOUDINARY_API_SECRET : process.env.E2E_MEDIA_ENABLED === "1";
const community = "/communities/seed-vigilens-community";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBYQAAAAASUVORK5CYII=", "base64");

test("an administrator manages the community photo and a member can view it", async ({ page, browser, previewContext }) => {
  test.setTimeout(300_000);
  test.skip(!password || !enabled, "The synthetic accounts and isolated Cloudinary environment are required.");
  const member = await browser.newPage(previewContext);
  try {
    for (const [target, role] of [[page, "admin"], [member, "member"]] as const) {
      await target.goto("/login");
      await target.getByRole("textbox", { name: "Email", exact: true }).fill(`${role}@vigilens.example`);
      await target.getByLabel("Password", { exact: true }).fill(password!);
      await target.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(target.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    }
    await page.goto(`${community}/info`);
    const photoSection = page.getByRole("region").filter({ has: page.getByRole("heading", { name: "Community photo" }) });
    const input = photoSection.getByLabel("Add photo", { exact: true });
    await expect(input).toBeEnabled();
    await input.setInputFiles({ name: "community.png", mimeType: "image/png", buffer: png });
    await expect(photoSection.getByText("community.png", { exact: true })).toBeVisible();
    await photoSection.getByRole("button", { name: "Save photo" }).click();
    await expect(photoSection.getByRole("img", { name: "Current community photo" })).toBeVisible();
    await member.goto(community);
    const image = member.getByRole("img", { name: "Cedar Court community" });
    await expect(image).toBeVisible();
    const source = (await image.getAttribute("src"))!;
    expect((await member.request.get(source)).status()).toBe(200);
    const denied = await member.request.post("/api/uploads", {
      headers: { Origin: origin },
      data: { communityId: "seed-vigilens-community", issueId: null, draftKey: crypto.randomUUID(), purpose: "COMMUNITY", type: "PHOTO", bytes: png.length },
    });
    expect(denied.status()).toBe(403);
    await photoSection.getByLabel("Remove current photo").check();
    await photoSection.getByRole("button", { name: "Save photo" }).click();
    await expect(photoSection.getByRole("img", { name: "Current community photo" })).toHaveCount(0);
    expect((await member.request.get(source)).status()).toBe(404);
  } finally {
    await member.close();
  }
});
