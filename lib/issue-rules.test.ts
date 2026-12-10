import { describe, expect, it } from "vitest";
import { DAY_MS } from "@/lib/constants";
import { getIssueDelay } from "@/lib/delay-rules";
import { reopenReason, severityLabel } from "@/lib/issue-rules";

describe("resolution feedback", () => {
  it.each([
    [1, 1, 2, null],
    [3, 12, 2, "FLAGGED_NOT_FIXED"],
    [4, 8, 0, "LOW_SATISFACTION"],
    [3, 3, 2, "FLAGGED_NOT_FIXED"],
    [0, 0, 4, "FLAGGED_NOT_FIXED"],
    [4, 9, 0, null],
    [4, 16, 2, null],
  ] as const)("evaluates %i ratings totaling %i and %i flags", (ratings, total, flags, reason) => {
    expect(reopenReason(ratings, total, flags)).toBe(reason);
  });
});

describe("issue delay", () => {
  const at = (day: number) => new Date(Date.UTC(2026, 0, 1) + day * DAY_MS);
  const work = { toStatus: "IN_PROGRESS", changedAt: at(1), deadlines: [
    { deadline: at(4), effectiveAt: at(1) },
    { deadline: at(12), effectiveAt: at(7) },
  ] } as const;

  it("preserves lateness from a superseded estimate after resolution", () => {
    const resolved = { toStatus: "RESOLVED", changedAt: at(9), deadlines: [] } as const;
    const history = [{ ...work, deadlines: [...work.deadlines] }, { ...resolved, deadlines: [] }];
    expect(getIssueDelay(history, "RESOLVED", at(9))).toEqual({ milliseconds: 3 * DAY_MS, status: "IN_PROGRESS", historical: true });
  });

  it("uses the revised estimate for live delay", () => {
    const history = [{ ...work, deadlines: [...work.deadlines] }];
    expect(getIssueDelay(history, "IN_PROGRESS", at(9))).toBeNull();
    expect(getIssueDelay(history, "IN_PROGRESS", at(12))).toEqual({ milliseconds: 0, status: "IN_PROGRESS", historical: false });
  });

  it("uses the fallback after a fresh transition", () => {
    const history = [{ toStatus: "ACKNOWLEDGED" as const, changedAt: at(9), deadlines: [] }];
    expect(getIssueDelay(history, "ACKNOWLEDGED", at(22))).toBeNull();
    expect(getIssueDelay(history, "ACKNOWLEDGED", at(24))).toEqual({ milliseconds: DAY_MS, status: "ACKNOWLEDGED", historical: false });
  });
});

it("rounds a half-step median upward for the label", () => {
  expect(severityLabel(2.5)).toBe("Major");
});
