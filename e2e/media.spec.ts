import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { test } from "./fixtures";

const origin = process.env.PLAYWRIGHT_TEST_BASE_URL || "http://localhost:3000";
const local = new URL(origin).hostname === "localhost";
const password = local ? process.env.VIGILENS_SEED_PASSWORD : process.env.E2E_SEED_PASSWORD;
const enabled = local ? process.env.CLOUDINARY_API_SECRET : process.env.E2E_MEDIA_ENABLED === "1";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBYQAAAAASUVORK5CYII=", "base64");
const community = "/communities/seed-vigilens-community";

async function signIn(page: Page, role: "admin" | "member") {
  await page.goto("/login?next=%2Fprofile");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(`${role}@vigilens.example`);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible({ timeout: 60_000 });
}

async function compose(page: Page, title: string) {
  await page.goto(`${community}/report`);
  await page.getByRole("textbox", { name: "Description", exact: true }).fill(title);
  await page.getByRole("textbox", { name: "Location", exact: true }).fill("Cedar Court");
  await page.getByRole("radio", { name: "Minor", exact: true }).check();
}

test("verified photos respect issue visibility and old attachment links", async ({ page, browser, previewContext }) => {
  test.setTimeout(300_000);
  test.skip(!password || !enabled, "An isolated Cloudinary integration and synthetic accounts are required.");
  const member = await browser.newPage(previewContext);
  try {
    await signIn(page, "admin");
    await signIn(member, "member");
    const title = `Private photo QA ${randomUUID().slice(0, 8)}`;
    await compose(page, title);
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
      const guest = await browser.newContext(previewContext);
      try { expect((await guest.request.get(path)).status()).toBe(401); } finally { await guest.close(); }
    }

    await member.goto(page.url());
    await member.getByText("Issue options", { exact: true }).click();
    await member.getByRole("combobox", { name: "Report this issue" }).selectOption("IRRELEVANT");
    await member.getByRole("button", { name: "Report issue", exact: true }).click();
    await expect(member.getByRole("combobox", { name: "Report this issue" })).toHaveValue("");
    await page.goto(`${community}/info`);
    await page.getByRole("tab", { name: "Reports", exact: true }).click();
    const report = page.getByRole("article").filter({ hasText: title });
    await report.getByRole("button", { name: "Hide issue", exact: true }).click();
    await expect(report).toHaveCount(0);
    for (const path of [original, thumbnail]) {
      expect((await member.request.get(path)).status()).toBe(404);
      expect((await page.request.get(path)).status()).toBe(200);
    }
  } finally { await member.close(); }
});

test("a 50 MB protected video supports media ranges", async ({ page, browser, previewContext }, testInfo) => {
  test.setTimeout(300_000);
  test.skip(!password || !enabled || process.env.E2E_LARGE_MEDIA !== "1", "Enable the real-provider large video check explicitly.");
  await signIn(page, "admin");
  await compose(page, `Private video QA ${randomUUID().slice(0, 8)}`);
  const frames = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const context = canvas.getContext("2d")!;
    const stream = canvas.captureStream(20);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
    const chunks: Blob[] = [];
    recorder.addEventListener("dataavailable", (event) => chunks.push(event.data));
    const complete = new Promise<void>((resolve) => recorder.addEventListener("stop", () => resolve(), { once: true }));
    recorder.start();
    for (let frame = 0; frame < 24; frame++) {
      context.fillStyle = frame % 2 ? "#234b37" : "#529e72";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await new Promise((resolve) => setTimeout(resolve, 55));
    }
    recorder.stop();
    await complete;
    stream.getTracks().forEach((track) => track.stop());
    return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
  });
  expect(frames.length).toBeGreaterThan(0);
  const bytes = Buffer.alloc(50 * 1024 * 1024);
  bytes.set(frames);
  // A WebM Void element pads the file without changing the recorded frames.
  bytes[frames.length] = 0xec;
  bytes.writeUInt32BE(0x10000000 + bytes.length - frames.length - 5, frames.length + 1);
  const file = testInfo.outputPath("synthetic-50mb.webm");
  await writeFile(file, bytes);
  try {
    await page.getByLabel("Add video", { exact: true }).setInputFiles(file);
    await expect(page.getByText("synthetic-50mb.webm", { exact: true })).toBeVisible({ timeout: 120_000 });
  } finally {
    await unlink(file);
  }
  await page.getByRole("button", { name: "Post issue", exact: true }).click();
  const player = page.getByLabel("Issue video", { exact: true });
  await expect(player).toBeVisible({ timeout: 60_000 });
  const path = (await player.getAttribute("src"))!;
  const start = await page.request.get(path, { headers: { Range: "bytes=0-1023" } });
  expect(start.status()).toBe(206);
  expect(start.headers()["content-range"]).toBe(`bytes 0-1023/${bytes.length}`);
  const last = await page.request.get(path, { headers: { Range: "bytes=-1024" } });
  expect(last.status()).toBe(206);
  expect((await last.body()).length).toBe(1024);
  const guest = await browser.newContext(previewContext);
  try {
    expect((await guest.request.get(path, { headers: { Range: "bytes=0-1023" } })).status()).toBe(401);
  } finally { await guest.close(); }
});
