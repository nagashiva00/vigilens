export const ACTIVE_ISSUE_STATUSES = ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] as const;
export const CLOSED_ISSUE_STATUSES = ["CLOSED", "NOT_ACTIONABLE"] as const;
export type IssueStatus = typeof ACTIVE_ISSUE_STATUSES[number] | "RESOLVED" | typeof CLOSED_ISSUE_STATUSES[number];

export const STATUS_LABELS: Record<IssueStatus, string> = {
  OPEN: "Open",
  ACKNOWLEDGED: "Acknowledged",
  IN_PROGRESS: "In Progress",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
  NOT_ACTIONABLE: "Not Actionable",
};

export const SEVERITY_LABELS = ["Minor", "Moderate", "Major", "Critical"] as const;
export const SATISFACTION_LABELS = ["Poor", "Fair", "Good", "Great", "Excellent"] as const;

export function issueTitle(description: string) {
  return description.split(/\r?\n/, 1)[0].trim();
}

export function severityLabel(median: number) {
  return SEVERITY_LABELS[Math.round(median) - 1];
}

export function isActiveIssue(status: IssueStatus): boolean {
  return status === "OPEN" || status === "ACKNOWLEDGED" || status === "IN_PROGRESS";
}

export function isClosedIssue(status: IssueStatus): boolean {
  return status === "CLOSED" || status === "NOT_ACTIONABLE";
}

export function sectionForStatus(status: IssueStatus) {
  if (isActiveIssue(status)) return "active";
  return status === "RESOLVED" ? "resolved" : "closed";
}

export function reopenReason(ratings: number, ratingTotal: number, flags: number) {
  const responses = ratings + flags;
  if (responses < 4) return null;
  if (5 * flags >= 2 * responses) return "FLAGGED_NOT_FIXED" as const;
  if (ratings && ratingTotal <= 2 * ratings) return "LOW_SATISFACTION" as const;
  return null;
}
