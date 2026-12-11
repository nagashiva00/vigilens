import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";

const origin = process.env.PLAYWRIGHT_TEST_BASE_URL || "http://localhost:3000";
const password = new URL(origin).hostname === "localhost" ? process.env.VIGILENS_SEED_PASSWORD : process.env.E2E_SEED_PASSWORD;
const community = "/communities/seed-vigilens-community";
const wcag = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function scan(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(wcag).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }))).toEqual([]);
  expect(await page.locator("body").evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
}

test("privacy policy is accessible from public account pages", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 820 });
  for (const path of ["/login", "/signup"]) {
    await page.goto(path);
    await page.getByRole("link", { name: "Privacy policy", exact: true }).press("Enter");
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole("heading", { name: "Privacy policy", level: 1 })).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Accounts and Google sign-in" })).toBeVisible();
  await scan(page);
});

for (const width of [375, 768]) {
  test(`keyboard navigation and accessibility at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
    await scan(page);
    test.skip(!password, "An isolated administrator account is required for the signed-in checks.");

    await page.getByRole("textbox", { name: "Email", exact: true }).fill("admin@vigilens.example");
    await page.getByLabel("Password", { exact: true }).fill(password!);
    const signIn = page.getByRole("button", { name: "Sign in", exact: true });
    await expect(signIn).toBeEnabled();
    await signIn.press("Enter");
    await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    await scan(page);
    const open = page.getByRole("tab", { name: "Open", exact: true });
    const updates = page.getByRole("tab", { name: "Updates", exact: true });
    await open.focus();
    await page.keyboard.press("ArrowRight");
    await expect(updates).toBeFocused();
    await expect(open).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Space");
    await expect(page.getByRole("tabpanel", { name: "Updates", exact: true })).toBeVisible();
    await expect(updates).toHaveAttribute("aria-selected", "true");

    await page.goto(community);
    const active = page.getByRole("tab", { name: "Active", exact: true });
    const closed = page.getByRole("tab", { name: "Closed", exact: true });
    await active.focus();
    await page.keyboard.press("End");
    await expect(closed).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("tabpanel", { name: "Closed", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Report issue", exact: true }).press("Enter");
    await expect(page.getByRole("heading", { name: "Report an issue", exact: true })).toBeVisible();
    await expect(page.getByRole("main")).toBeFocused();
    await expect(page.getByRole("textbox", { name: "Description", exact: true })).toHaveAttribute("aria-required", "true");
    await expect(page.getByRole("radiogroup", { name: "Severity", exact: true })).toHaveAttribute("aria-required", "true");
    await scan(page);
    await page.getByRole("button", { name: "Pin exact location", exact: true }).press("Enter");
    const pin = page.getByRole("button", { name: "Pin map center", exact: true });
    await expect(pin).toBeEnabled();
    await page.getByRole("region", { name: "Map for choosing an issue location" }).focus();
    await page.keyboard.press("ArrowRight");
    await pin.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: /^Pin set at / })).toBeVisible();
    await page.getByRole("button", { name: "Remove pin", exact: true }).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: /^Pin set at / })).toHaveCount(0);

    await page.goto(`${community}/info`);
    await page.getByRole("tab", { name: "General", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Members", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("tabpanel", { name: "Members", exact: true })).toBeVisible();
    await scan(page);
  });
}
