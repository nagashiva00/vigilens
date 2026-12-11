import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";

const origin = process.env.PLAYWRIGHT_TEST_BASE_URL || "http://localhost:3000";
const password = new URL(origin).hostname === "localhost" ? process.env.VIGILENS_SEED_PASSWORD : process.env.E2E_SEED_PASSWORD;

async function authenticate(page: Page, role: "admin" | "member") {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(`${role}@vigilens.example`);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
}

async function postIssue(page: Page, title: string) {
  await page.goto("/communities/seed-vigilens-community");
  await page.getByRole("link", { name: "Report issue", exact: true }).click();
  await page.getByRole("textbox", { name: "Description", exact: true }).fill(`${title}\nSynthetic workflow verification.`);
  await page.getByRole("radio", { name: "Moderate", exact: true }).check();
  await page.getByRole("textbox", { name: "Location", exact: true }).fill("Cedar Court entrance");
  await page.getByRole("button", { name: "Post issue", exact: true }).click();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  return page.url();
}

test("reporting, median severity, resolution, reopening, and a second attempt", async ({ browser, previewContext }) => {
  test.setTimeout(420_000);
  test.skip(!password, "A synthetic account password is required.");
  const admin = await browser.newPage({ ...previewContext, viewport: { width: 1280, height: 800 } });
  const member = await browser.newPage({ ...previewContext, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  try {
    await Promise.all([authenticate(admin, "admin"), authenticate(member, "member")]);
    const title = `Entrance light QA ${randomUUID().slice(0, 8)}`;
    const issue = await postIssue(member, title);
    await admin.goto(issue);
    await admin.getByRole("button", { name: "Affects me too" }).click();
    await expect(admin.getByRole("button", { name: "Affects me too" })).toHaveAttribute("aria-pressed", "true");
    await admin.getByRole("button", { name: "Moderate · 1 rating", exact: true }).click();
    await admin.getByRole("button", { name: "Major", exact: true }).click();
    await expect(admin.getByRole("button", { name: "Major · 2 ratings", exact: true })).toHaveAttribute("title", "Median severity 2.5 out of 4");
    await admin.getByRole("textbox", { name: "Add a comment" }).fill("I checked the entrance.");
    await admin.getByRole("button", { name: "Post comment", exact: true }).click();
    await expect(admin.getByRole("paragraph").filter({ hasText: /^I checked the entrance\.$/ })).toBeVisible();
    await admin.getByRole("button", { name: "Acknowledge", exact: true }).click();
    await expect(admin.getByText("Acknowledged", { exact: true })).toBeVisible();

    await member.reload();
    await member.getByRole("textbox", { name: "Update", exact: true }).fill("The backup light is working.");
    await member.getByRole("button", { name: "Post update", exact: true }).click();
    await expect(member.getByRole("paragraph").filter({ hasText: /^The backup light is working\.$/ })).toBeVisible();

    await admin.reload();
    await admin.getByText("Resolve issue", { exact: true }).click();
    await admin.getByRole("textbox", { name: "Resolution note", exact: true }).fill("Replaced the lamp.");
    await admin.getByRole("button", { name: "Mark resolved", exact: true }).click();
    await expect(admin.getByText("Replaced the lamp.", { exact: true })).toBeVisible();
    await member.reload();
    for (const page of [admin, member]) {
      await page.getByRole("radio", { name: "Great", exact: true }).check();
      await page.getByRole("button", { name: "Save satisfaction rating", exact: true }).click();
      await expect(page.getByRole("button", { name: "Update satisfaction rating", exact: true })).toBeVisible();
    }
    for (const page of [member, admin]) {
      await page.getByText("Not actually fixed", { exact: true }).click();
      await page.getByRole("textbox", { name: "Reason", exact: true }).fill("The light failed again.");
      await page.getByRole("button", { name: "Flag resolution", exact: true }).click();
      if (page === member) await expect(page.getByText("You flagged this resolution.", { exact: true })).toBeVisible();
    }
    await expect(admin.getByText("Acknowledged", { exact: true })).toBeVisible();
    await admin.getByText("Resolve issue", { exact: true }).click();
    await admin.getByRole("textbox", { name: "Resolution note", exact: true }).fill("Repaired the connection and tested the lamp.");
    await admin.getByRole("button", { name: "Mark resolved", exact: true }).click();
    await expect(admin.getByRole("heading", { name: "Resolution attempt 2", exact: true })).toBeVisible();
    await admin.getByText("1 earlier attempt", { exact: true }).click();
    await expect(admin.getByText("Reopened after members flagged the fix.", { exact: true })).toBeVisible();
  } finally {
    await Promise.all([admin.close(), member.close()]);
  }
});

test("a moderator can hide and unhide a reported issue without exposing it to another member", async ({ browser, previewContext }) => {
  test.setTimeout(300_000);
  test.skip(!password, "A synthetic account password is required.");
  const admin = await browser.newPage(previewContext);
  const member = await browser.newPage(previewContext);
  try {
    await Promise.all([authenticate(admin, "admin"), authenticate(member, "member")]);
    const title = `Notice board QA ${randomUUID().slice(0, 8)}`;
    const issue = await postIssue(admin, title);
    await member.goto(issue);
    await member.getByText("Issue options", { exact: true }).click();
    await member.getByRole("combobox", { name: "Report this issue" }).selectOption("IRRELEVANT");
    await member.getByRole("button", { name: "Report issue", exact: true }).click();
    await expect(member.getByRole("combobox", { name: "Report this issue" })).toHaveValue("");
    await admin.goto("/communities/seed-vigilens-community/info");
    await admin.getByRole("tab", { name: "Reports", exact: true }).click();
    const report = admin.getByRole("article").filter({ hasText: title });
    await report.getByRole("button", { name: "Hide issue", exact: true }).click();
    await expect(report).toHaveCount(0);
    await member.reload();
    await expect(member.getByRole("heading", { name: "Page unavailable", exact: true })).toBeVisible();

    await admin.getByText("Hidden issues", { exact: true }).click();
    const row = admin.locator("div").filter({ has: admin.getByRole("link", { name: title, exact: true }) })
      .filter({ has: admin.getByRole("button", { name: "Unhide issue", exact: true }) }).last();
    await row.getByRole("button", { name: "Unhide issue", exact: true }).click();
    await expect(admin.getByRole("link", { name: title, exact: true })).toHaveCount(0);
    await member.reload();
    await expect(member.getByRole("heading", { name: title, exact: true })).toBeVisible();
  } finally {
    await Promise.all([admin.close(), member.close()]);
  }
});

test("a duplicate merge preserves distinct participation and the original issue link", async ({ browser, previewContext }) => {
  test.setTimeout(360_000);
  test.skip(!password, "A synthetic account password is required.");
  const admin = await browser.newPage(previewContext);
  const member = await browser.newPage(previewContext);
  try {
    await authenticate(admin, "admin");
    await authenticate(member, "member");
    const suffix = randomUUID().slice(0, 8);
    const targetTitle = `Library stairs QA ${suffix}`;
    const sourceTitle = `Loose library stair QA ${suffix}`;
    const target = await postIssue(admin, targetTitle);
    const source = await postIssue(member, sourceTitle);

    await member.getByRole("button", { name: "Affects me too" }).click();
    await expect(member.getByRole("button", { name: "Affects me too" })).toHaveText("1");
    await member.getByRole("textbox", { name: "Add a comment" }).fill("The third step moves when stepped on.");
    await member.getByRole("button", { name: "Post comment", exact: true }).click();
    await expect(member.getByRole("paragraph").filter({ hasText: /^The third step moves when stepped on\.$/ })).toBeVisible();
    await member.getByText("Suggest a duplicate", { exact: true }).click();
    const suggestedTarget = member.getByRole("combobox", { name: "Related active issue", exact: true });
    await suggestedTarget.selectOption({ label: targetTitle });
    await member.getByRole("button", { name: "Send suggestion", exact: true }).click();
    await expect(suggestedTarget).toHaveValue("");

    await member.goto(target);
    await member.getByRole("button", { name: "Affects me too" }).click();
    await expect(member.getByRole("button", { name: "Affects me too" })).toHaveText("1");
    await admin.goto(source);
    await admin.getByRole("button", { name: "Affects me too" }).click();
    await expect(admin.getByRole("button", { name: "Affects me too" })).toHaveText("2");
    await admin.getByRole("button", { name: "Moderate · 1 rating", exact: true }).click();
    await admin.getByRole("button", { name: "Critical", exact: true }).click();
    await expect(admin.getByRole("button", { name: "Major · 2 ratings", exact: true })).toBeVisible();

    await admin.goto("/communities/seed-vigilens-community/info");
    await admin.getByRole("tab", { name: "Reports", exact: true }).click();
    await admin.getByText("Duplicate suggestions", { exact: true }).click();
    const suggestion = admin.getByRole("article").filter({ hasText: sourceTitle });
    await suggestion.getByRole("textbox", { name: "Reason for merging" }).fill("Both reports describe the same step.");
    await suggestion.getByRole("button", { name: "Confirm merge", exact: true }).click();
    await expect(suggestion).toHaveCount(0);
    await member.goto(source);
    await member.getByRole("link", { name: "Open the current issue", exact: true }).click();
    await expect(member.getByRole("heading", { name: targetTitle, exact: true })).toBeVisible();
    await expect(member.getByRole("button", { name: "Affects me too" })).toHaveText("2");
    await expect(member.getByRole("button", { name: "Moderate · 2 ratings", exact: true })).toHaveAttribute("title", "Median severity 2 out of 4");
    await expect(member.getByText("From a merged report", { exact: true })).toBeVisible();
  } finally {
    await Promise.all([admin.close(), member.close()]);
  }
});
