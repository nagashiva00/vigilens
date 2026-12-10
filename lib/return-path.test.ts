import { expect, it } from "vitest";
import { returnPath } from "@/lib/return-path";

it("preserves protected paths and query parameters", () => {
  expect(returnPath("/communities/cedar-court?tab=delayed")).toBe("/communities/cedar-court?tab=delayed");
  expect(returnPath("/?tab=updates")).toBe("/?tab=updates");
});

it.each(["//outside.example", "https://outside.example", "/\\outside.example", "/%2f%2foutside.example", "/login", "/api/auth/sign-out"])(
  "uses Home for an unrecognized return path %s",
  (path) => expect(returnPath(path)).toBe("/"),
);
