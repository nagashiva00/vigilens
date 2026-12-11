import "server-only";
import type { Issue, IssueStatus, NotificationType, Prisma, SatisfactionLevel } from "@/generated/prisma/client";
import { Prisma as SQL } from "@/generated/prisma/client";
import { DEFAULT_DELAY_MS, FEEDBACK_WINDOW_MS } from "@/lib/constants";
import { ActionError } from "@/lib/errors";
import { getIssueDelay } from "@/lib/delay-rules";
import { ACTIVE_ISSUE_STATUSES, STATUS_LABELS, isActiveIssue, reopenReason } from "@/lib/issue-rules";
import { getPrisma } from "@/lib/prisma";
import { assertOriginalIssue, databaseTime, inIssueTransaction, requireIssueAccess, requireIssueAdmin } from "./issue-access";
import { claimUploads } from "./issue-media";

type StatusInput = {
  expected: IssueStatus;
  next: "ACKNOWLEDGED" | "IN_PROGRESS" | "RESOLVED" | "NOT_ACTIONABLE";
  note: string;
  estimate: Date | null;
  draftKey: string;
  uploadIds: string[];
};

const satisfactionScore: Record<SatisfactionLevel, number> = {
  POOR: 1, FAIR: 2, GOOD: 3, GREAT: 4, EXCELLENT: 5,
};

const allowed: Partial<Record<IssueStatus, IssueStatus[]>> = {
  OPEN: ["ACKNOWLEDGED", "NOT_ACTIONABLE"],
  ACKNOWLEDGED: ["IN_PROGRESS", "RESOLVED", "NOT_ACTIONABLE"],
  IN_PROGRESS: ["RESOLVED", "NOT_ACTIONABLE"],
};

async function latestAttempt(db: Prisma.TransactionClient, issueId: string) {
  return db.attempt.findFirst({ where: { issueId }, orderBy: { attemptNumber: "desc" } });
}

async function addHistory(db: Prisma.TransactionClient, issue: Issue, next: IssueStatus, now: Date, actorId?: string) {
  return db.issueStatusHistory.create({
    data: { issueId: issue.id, fromStatus: issue.status, toStatus: next, changedById: actorId, changedAt: now },
  });
}

export async function notifyIssueParticipants(
  db: Prisma.TransactionClient,
  issue: Issue,
  type: NotificationType,
  message: string,
  admins = false,
) {
  const visibility: Prisma.CommunityMembershipWhereInput = issue.isHidden
    ? { OR: [{ role: "ADMIN" }, { userId: issue.reporterId }] } : {};
  const recipients = await db.communityMembership.findMany({
    where: {
      communityId: issue.communityId, ...visibility,
      AND: [{ OR: [
        { userId: issue.reporterId },
        { user: { issueVotes: { some: { issueId: issue.id } } } },
        { user: { issueComments: { some: { issueId: issue.id } } } },
        ...(admins ? [{ role: "ADMIN" } as const] : []),
      ] }],
    },
    select: { userId: true },
  });
  if (recipients.length) {
    await db.notification.createMany({
      data: recipients.map(({ userId }) => ({ userId, communityId: issue.communityId, issueId: issue.id, type, message })),
    });
  }
}

export function setIssueStatus(adminId: string, issueId: string, input: StatusInput) {
  return inIssueTransaction(issueId, async (db, issue) => {
    requireIssueAdmin(await requireIssueAccess(db, adminId, issue, true));
    assertOriginalIssue(issue);
    if (issue.isHidden || issue.status !== input.expected || !allowed[issue.status]?.includes(input.next)) {
      throw new ActionError(409, "This status changed. Refresh the issue and review the available actions.");
    }
    const now = await databaseTime(db);
    const next = input.next;
    if (next === "RESOLVED") {
      if (!input.note) throw new ActionError(400, "Describe the resolution.");
      const uploads = await claimUploads(db, {
        actorId: adminId, communityId: issue.communityId, issueId, draftKey: input.draftKey, purpose: "PROOF",
      }, input.uploadIds, now);
      if (uploads.some(({ type }) => type !== "PHOTO")) throw new ActionError(400, "Resolution proof must be photos.");
      const previous = await latestAttempt(db, issueId);
      await db.attempt.create({
        data: {
          issueId, attemptNumber: (previous?.attemptNumber ?? 0) + 1,
          resolutionNote: input.note, resolvedAt: now, resolvedById: adminId,
          media: { createMany: { data: uploads.map(({ id }, order) => ({ uploadId: id, order })) } },
        },
      });
    }
    if (next === "NOT_ACTIONABLE") {
      if (!input.note) throw new ActionError(400, "Explain why this issue cannot be acted on.");
      await db.auditLog.create({
        data: { actorId: adminId, communityId: issue.communityId, action: "ISSUE_NOT_ACTIONABLE", targetId: issueId, reason: input.note },
      });
    }
    const stay = await addHistory(db, issue, next, now, adminId);
    if (next === "IN_PROGRESS" && input.estimate) {
      await recordEstimate(db, issue, stay.id, adminId, input.estimate, now, input.note);
    }
    await db.issue.update({
      where: { id: issueId },
      data: { status: next, notActionableReason: next === "NOT_ACTIONABLE" ? input.note : undefined },
    });
    await notifyIssueParticipants(db, issue, "ISSUE_STATUS_CHANGED", `An issue you follow moved to ${STATUS_LABELS[next]}.`);
  });
}

async function recordEstimate(
  db: Prisma.TransactionClient, issue: Issue, stayId: string, adminId: string, deadline: Date, now: Date, reason: string,
) {
  if (deadline <= now) throw new ActionError(400, "Choose an expected resolution date in the future.");
  const prior = issue.inProgressEstimatedAt;
  if (prior && !reason) throw new ActionError(400, "Explain why you are replacing the earlier estimate.");
  await db.issueDeadline.create({ data: { stayId, actorId: adminId, deadline, effectiveAt: now, reason: reason || null } });
  await db.issue.update({ where: { id: issue.id }, data: { inProgressEstimatedAt: deadline } });
  if (prior) {
    await db.auditLog.create({
      data: {
        actorId: adminId, communityId: issue.communityId, action: "IN_PROGRESS_ESTIMATE_REVISED", targetId: issue.id, reason,
        details: { stayId, previousDeadline: prior.toISOString(), revisedDeadline: deadline.toISOString() },
      },
    });
  }
}

export function reviseIssueEstimate(adminId: string, issueId: string, deadline: Date, reason: string) {
  return inIssueTransaction(issueId, async (db, issue) => {
    requireIssueAdmin(await requireIssueAccess(db, adminId, issue, true));
    assertOriginalIssue(issue);
    if (issue.status !== "IN_PROGRESS" || issue.isHidden) throw new ActionError(409, "This issue is no longer in progress.");
    const stay = await db.issueStatusHistory.findFirstOrThrow({
      where: { issueId, toStatus: "IN_PROGRESS" }, orderBy: [{ changedAt: "desc" }, { id: "desc" }],
    });
    await recordEstimate(db, issue, stay.id, adminId, deadline, await databaseTime(db), reason);
  });
}

type Feedback = { level: SatisfactionLevel; comment: string | null } | { reason: string };

export async function submitIssueFeedback(actorId: string, attemptId: string, feedback: Feedback) {
  const parent = await getPrisma().attempt.findUnique({ where: { id: attemptId }, select: { issueId: true } });
  if (!parent) throw new ActionError(404, "Resolution attempt not found.");
  return inIssueTransaction(parent.issueId, async (db, issue) => {
    await requireIssueAccess(db, actorId, issue, true);
    assertOriginalIssue(issue);
    const attempt = await latestAttempt(db, issue.id);
    const now = await databaseTime(db);
    if (issue.isHidden || issue.status !== "RESOLVED" || attempt?.id !== attemptId || attempt.reopenedAt ||
      now.getTime() >= attempt.resolvedAt.getTime() + FEEDBACK_WINDOW_MS) {
      throw new ActionError(409, "Feedback for this resolution has ended. Refresh the issue.");
    }
    const key = { attemptId, userId: actorId };
    if ("level" in feedback) {
      await db.satisfactionRating.upsert({
        where: { attemptId_userId: key }, create: { ...key, ...feedback }, update: feedback,
      });
    } else {
      const result = await db.notFixedFlag.createMany({
        data: [{ ...key, reason: feedback.reason }], skipDuplicates: true,
      });
      if (!result.count) throw new ActionError(409, "You have already flagged this resolution.");
    }
    const [ratings, flags] = await Promise.all([
      db.satisfactionRating.findMany({ where: { attemptId }, select: { level: true } }),
      db.notFixedFlag.count({ where: { attemptId } }),
    ]);
    const reason = reopenReason(ratings.length, ratings.reduce((sum, row) => sum + satisfactionScore[row.level], 0), flags);
    if (!reason) return;
    await db.attempt.update({ where: { id: attemptId }, data: { reopenedAt: now, reopenReason: reason } });
    await db.issue.update({ where: { id: issue.id }, data: { status: "ACKNOWLEDGED" } });
    await addHistory(db, issue, "ACKNOWLEDGED", now);
    await notifyIssueParticipants(db, issue, "ISSUE_REOPENED", "Community feedback reopened a resolved issue.", true);
  });
}

export function listExpiredResolutions(now: Date, take: number) {
  return getPrisma().issue.findMany({
    where: {
      status: "RESOLVED", deletedAt: null, mergedIntoId: null,
      attempts: { some: { reopenedAt: null, resolvedAt: { lte: new Date(now.getTime() - FEEDBACK_WINDOW_MS) } } },
    },
    select: { id: true },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
    take,
  });
}

export function closeElapsedResolution(issueId: string) {
  return inIssueTransaction(issueId, async (db, issue) => {
    if (issue.status !== "RESOLVED" || issue.deletedAt || issue.mergedIntoId) return false;
    const attempt = await latestAttempt(db, issue.id);
    const now = await databaseTime(db);
    if (!attempt || attempt.reopenedAt || now.getTime() < attempt.resolvedAt.getTime() + FEEDBACK_WINDOW_MS) return false;
    await db.issue.update({ where: { id: issue.id }, data: { status: "CLOSED" } });
    await addHistory(db, issue, "CLOSED", now);
    await notifyIssueParticipants(db, issue, "ISSUE_STATUS_CHANGED", "The feedback window ended and the issue closed.");
    return true;
  });
}

export function listOverdueIssues(now: Date, limit: number) {
  const fallback = new Date(now.getTime() - DEFAULT_DELAY_MS);
  return getPrisma().$queryRaw<{ id: string }[]>`
    SELECT i.id
    FROM "Issue" i
    JOIN "Community" c ON c.id = i."communityId" AND NOT c."isArchived"
    CROSS JOIN LATERAL (
      SELECT h.id, h."changedAt", h."delayNotifiedAt"
      FROM "IssueStatusHistory" h WHERE h."issueId" = i.id AND h."toStatus" = i.status
      ORDER BY h."changedAt" DESC, h.id DESC LIMIT 1
    ) stay
    LEFT JOIN LATERAL (
      SELECT d.deadline FROM "IssueDeadline" d WHERE d."stayId" = stay.id
      ORDER BY d."effectiveAt" DESC, d.id DESC LIMIT 1
    ) estimate ON TRUE
    WHERE i.status::text IN (${SQL.join(ACTIVE_ISSUE_STATUSES)})
      AND NOT i."isHidden" AND i."deletedAt" IS NULL AND i."mergedIntoId" IS NULL
      AND stay."delayNotifiedAt" IS NULL
      AND (CASE WHEN estimate.deadline IS NULL THEN stay."changedAt" <= ${fallback} ELSE estimate.deadline <= ${now} END)
    ORDER BY COALESCE(estimate.deadline, stay."changedAt" + INTERVAL '14 days'), i.id
    LIMIT ${limit}
  `;
}

export function sendDelayAlert(issueId: string) {
  return inIssueTransaction(issueId, async (db, issue) => {
    if (!isActiveIssue(issue.status) || issue.isHidden || issue.deletedAt || issue.mergedIntoId) return false;
    const [community, admins, stays] = await Promise.all([
      db.community.findUniqueOrThrow({ where: { id: issue.communityId }, select: { isArchived: true } }),
      db.communityMembership.findMany({ where: { communityId: issue.communityId, role: "ADMIN" }, select: { userId: true } }),
      db.issueStatusHistory.findMany({
        where: { issueId }, orderBy: [{ changedAt: "asc" }, { id: "asc" }],
        include: { deadlines: { orderBy: [{ effectiveAt: "asc" }, { id: "asc" }] } },
      }),
    ]);
    const stay = stays.at(-1);
    const now = await databaseTime(db);
    if (community.isArchived || !admins.length || !stay || stay.delayNotifiedAt || !getIssueDelay(stays, issue.status, now)) return false;
    await db.issueStatusHistory.update({ where: { id: stay.id }, data: { delayNotifiedAt: now } });
    await db.notification.createMany({
      data: admins.map(({ userId }) => ({
        userId, communityId: issue.communityId, issueId, type: "ISSUE_DELAYED", message: "An issue in your community is delayed.",
      })),
    });
    return true;
  });
}
