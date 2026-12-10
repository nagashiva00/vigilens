export function dissolveQuorum(eligibleCount: number) {
  return Math.max(2, Math.ceil(eligibleCount / 2));
}

export function dissolveOutcome(requiredVotes: number, yes: number, no: number) {
  if (yes + no < requiredVotes) return { status: "FAILED", reason: "Insufficient turnout" } as const;
  if (yes <= no) return { status: "FAILED", reason: yes === no ? "Tie" : "No received more votes" } as const;
  return { status: "PASSED", reason: "Quorum and Yes majority reached" } as const;
}
