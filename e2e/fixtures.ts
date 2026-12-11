import { request, test as base, type BrowserContextOptions } from "@playwright/test";

async function previewStorage(baseURL: string | undefined) {
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (!secret) return;
  if (!baseURL) throw new Error("An exact preview URL is required for deployment protection.");
  const url = new URL(baseURL);
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash ||
      !/^vigilens-[a-z0-9-]+\.vercel\.app$/.test(url.hostname)) {
    throw new Error("The deployment protection secret requires a Vigilens Vercel preview URL.");
  }

  const client = await request.newContext({ baseURL: url.origin });
  try {
    await client.get("/api/health", {
      maxRedirects: 0,
      headers: { "x-vercel-protection-bypass": secret, "x-vercel-set-bypass-cookie": "true" },
    });
    const { cookies } = await client.storageState();
    const hostCookies = cookies.filter(({ domain }) => domain.replace(/^\./, "") === url.hostname);
    if (!hostCookies.length) throw new Error("Vercel did not issue a cookie for the preview origin.");
    const health = await client.get("/api/health", { maxRedirects: 0 });
    if (!health.ok()) throw new Error(`The preview health check returned HTTP ${health.status()}.`);
    return { cookies: hostCookies, origins: [] };
  } finally {
    await client.dispose();
  }
}

export const test = base.extend<{ previewContext: BrowserContextOptions }>({
  storageState: async ({ baseURL }, provide) => {
    await provide(await previewStorage(baseURL));
  },
  previewContext: async ({ baseURL, storageState }, provide) => {
    await provide({ baseURL, storageState });
  },
});
