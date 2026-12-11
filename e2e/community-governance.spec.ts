import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";

const target = process.env.PLAYWRIGHT_TEST_BASE_URL || "http://localhost:3000";
const local = new URL(target).hostname === "localhost";
const password = local ? process.env.VIGILENS_SEED_PASSWORD : process.env.E2E_SEED_PASSWORD;

async function signIn(page: Page, role: "admin" | "member") {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(`${role}@vigilens.example`);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
}

test("approval, voting and administrator handoff work across two sessions", async ({ browser, previewContext }) => {
  test.setTimeout(360_000);
  test.skip(!password, "The isolated environment requires seeded accounts.");
  const admin = await browser.newPage({ ...previewContext, viewport: { width: 1280, height: 800 } });
  const member = await browser.newPage({ ...previewContext, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const community = `Governance QA ${randomUUID().slice(0, 8)}`;

  try {
    await Promise.all([signIn(admin, "admin"), signIn(member, "member")]);
    await admin.getByRole("link", { name: "Communities", exact: true }).click();
    await admin.getByRole("link", { name: "Create community" }).click();
    await admin.getByRole("textbox", { name: "Name", exact: true }).fill(community);
    await admin.getByRole("radio", { name: /Approval/ }).check();
    await admin.getByRole("button", { name: "Create community" }).click();
    await expect(admin.getByRole("heading", { name: community })).toBeVisible();
    const communityUrl = admin.url();

    await member.getByRole("link", { name: "Explore", exact: true }).click();
    await member.getByRole("searchbox", { name: "Find a community" }).fill(community);
    await member.getByRole("button", { name: "Search" }).click();
    await member.getByRole("link", { name: community }).click();
    await member.getByText("Request to join", { exact: true }).click();
    await member.getByRole("textbox", { name: /^Note/ }).fill("Synthetic approval check");
    await member.getByRole("button", { name: "Send request" }).click();
    await expect(member.getByText("Your request is pending review.")).toBeVisible();

    await admin.reload();
    await admin.getByRole("link", { name: "Admin panel", exact: true }).click();
    await expect(admin).toHaveURL(communityUrl + "/info");
    await admin.getByRole("tab", { name: "Members", exact: true }).click();
    await admin.getByRole("button", { name: "Demo Member", exact: true }).click();
    await expect(admin.getByText("Synthetic approval check")).toBeVisible();
    await admin.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(admin.getByText("No pending requests.")).toBeVisible();

    await member.reload();
    await expect(member.getByRole("link", { name: "Community info", exact: true })).toBeVisible();
    await admin.getByRole("tab", { name: "General", exact: true }).click();
    await admin.getByText("Propose dissolve community", { exact: true }).click();
    await admin.getByRole("button", { name: "Open seven-day poll" }).click();
    await admin.getByRole("link", { name: "Back to community", exact: true }).click();
    await expect(admin.getByRole("heading", { name: "Dissolve community poll" })).toBeVisible();
    await admin.getByRole("button", { name: "Vote Yes" }).click();
    await expect(admin.getByText(/Your vote is Yes/)).toBeVisible();
    await member.reload();
    await member.getByRole("button", { name: "Vote No" }).click();
    await expect(member.getByText(/Your vote is No/)).toBeVisible();
    await member.getByRole("button", { name: "Vote Yes" }).click();
    await expect(member.getByText(/Your vote is Yes/)).toBeVisible();

    await admin.getByRole("link", { name: "Admin panel", exact: true }).click();
    await expect(admin).toHaveURL(communityUrl + "/info");
    await admin.getByRole("tab", { name: "Members", exact: true }).click();
    await admin.getByText("Leave community", { exact: true }).click();
    await admin.getByRole("combobox", { name: "New administrator" }).selectOption({ label: "Demo Member" });
    await admin.getByRole("button", { name: "Promote & leave", exact: true }).click();
    await expect(admin.getByRole("heading", { name: "Communities", exact: true })).toBeVisible();
    await member.goto(communityUrl);
    await expect(member.getByRole("link", { name: "Admin panel", exact: true })).toBeVisible();
    await admin.goto(communityUrl + "/info");
    await expect(admin.getByRole("heading", { name: "Page unavailable" })).toBeVisible();
  } finally {
    await Promise.all([admin.close(), member.close()]);
  }
});
