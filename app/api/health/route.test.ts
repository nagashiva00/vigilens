import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => ({ $queryRaw: query }) }));

describe("database health route", () => {
  beforeEach(() => query.mockReset());

  it("returns an uncached 200 after a successful query", async () => {
    query.mockResolvedValueOnce([{ "?column?": 1 }]);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok" });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("returns 503 without leaking connection error details", async () => {
    query.mockRejectedValueOnce(new Error("private database connection details"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "unavailable" });
  });
});
