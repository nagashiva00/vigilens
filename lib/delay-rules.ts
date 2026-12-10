import { DEFAULT_DELAY_MS } from "@/lib/constants";
import { isActiveIssue, type IssueStatus } from "@/lib/issue-rules";

type Stay = {
  toStatus: IssueStatus;
  changedAt: Date;
  deadlines: { deadline: Date; effectiveAt: Date }[];
};

export function getIssueDelay(stays: Stay[], status: IssueStatus, now: Date) {
  let historical: { milliseconds: number; status: IssueStatus } | null = null;
  for (const [index, stay] of stays.entries()) {
    if (!isActiveIssue(stay.toStatus)) continue;
    let deadline = stay.changedAt.getTime() + DEFAULT_DELAY_MS;
    const end = stays[index + 1]?.changedAt;
    for (const revision of stay.deadlines) {
      if (revision.effectiveAt > (end ?? now)) break;
      const overdue = revision.effectiveAt.getTime() - deadline;
      if (overdue > (historical?.milliseconds ?? 0)) historical = { milliseconds: overdue, status: stay.toStatus };
      deadline = revision.deadline.getTime();
    }
    const overdue = (end ?? now).getTime() - deadline;
    if (!end && isActiveIssue(status) && overdue >= 0) {
      return { milliseconds: overdue, status: stay.toStatus, historical: false };
    }
    if (overdue > (historical?.milliseconds ?? 0)) historical = { milliseconds: overdue, status: stay.toStatus };
  }
  return !isActiveIssue(status) && historical ? { ...historical, historical: true } : null;
}
