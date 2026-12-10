import { describe, expect, it } from "vitest";
import { dissolveOutcome, dissolveQuorum } from "./poll-rules";

describe("dissolve voting", () => {
  it("uses a minimum of two ballots and rounds half the electorate upward", () => {
    expect(dissolveQuorum(2)).toBe(2);
    expect(dissolveQuorum(5)).toBe(3);
    expect(dissolveQuorum(6)).toBe(3);
    expect(dissolveQuorum(7)).toBe(4);
  });

  it("requires quorum and a strict Yes majority for six eligible members", () => {
    const quorum = dissolveQuorum(6);
    expect(dissolveOutcome(quorum, 0, 0).status).toBe("FAILED");
    expect(dissolveOutcome(quorum, 1, 0).status).toBe("FAILED");
    expect(dissolveOutcome(quorum, 2, 1).status).toBe("PASSED");
    expect(dissolveOutcome(quorum, 2, 2).status).toBe("FAILED");
    expect(dissolveOutcome(quorum, 1, 2).status).toBe("FAILED");
  });
});
