import "server-only";
import { Prisma, type Issue, type ReportReason } from "@/generated/prisma/client";
import { ActionError } from "@/lib/errors";
import { isActiveIssue } from "@/lib/issue-rules";
import { getPrisma } from "@/lib/prisma";
import { inCommunityTransaction, requireRole } from "@/lib/services/access";
import { assertOriginalIssue, databaseTime, inIssueTransaction, requireIssueAccess, requireIssueAdmin } from "./issue-access";

export function reportIssue(actorId: string, issueId: string, reason: ReportReason) {
  return inIssueTransaction(issueId, async (db, issue) => {
    await requireIssueAccess(db, actorId, issue, true);
    assertOriginalIssue(issue);
    if (issue.isHidden || issue.status === "NOT_ACTIONABLE") {
      throw new ActionError(409, "This issue is unavailable for reporting.");
    }
    const created = await db.report.createMany({
      data: [{ issueId, reporterId: actorId, reason }], skipDuplicates: true,
    });
    if (!created.count) throw new ActionError(409, "You already reported this issue.");
  });
}

export async function reviewIssueReport(adminId: string, reportId: string, hide: boolean) {
  const base = await getPrisma().report.findUnique({ where: { id: reportId }, select: { issueId: true } });
  if (!base) throw new ActionError(404, "Report not found.");
  return inIssueTransaction(base.issueId, async (db, issue) => {
    requireIssueAdmin(await requireIssueAccess(db, adminId, issue, true));
    assertOriginalIssue(issue);
    const report = await db.report.findUniqueOrThrow({ where: { id: reportId }, select: { status: true, reason: true } });
    if (report.status !== "OPEN" || (hide && (issue.isHidden || issue.status === "NOT_ACTIONABLE"))) {
      throw new ActionError(409, "This report is no longer eligible for that action.");
    }
    const now = await databaseTime(db);
    if (hide) await db.issue.update({ where: { id: issue.id }, data: { isHidden: true, hiddenAt: now } });
    await db.report.update({
      where: { id: reportId },
      data: { status: hide ? "HIDDEN" : "DISMISSED", resolvedAt: now, resolvedById: adminId },
    });
    await db.auditLog.create({
      data: {
        communityId: issue.communityId, actorId: adminId, reportId,
        action: hide ? "HIDE_POST" : "DISMISS_REPORT", targetId: issue.id, reason: report.reason,
      },
    });
    return issue.communityId;
  });
}

export function unhideIssue(adminId: string, issueId: string) {
  return inIssueTransaction(issueId, async (db, issue) => {
    requireIssueAdmin(await requireIssueAccess(db, adminId, issue, true));
    assertOriginalIssue(issue);
    if (!issue.isHidden) return;
    await db.issue.update({ where: { id: issue.id }, data: { isHidden: false, hiddenAt: null } });
    await db.auditLog.create({
      data: { communityId: issue.communityId, actorId: adminId, action: "UNHIDE_POST", targetId: issue.id },
    });
  });
}

function targetEligible(issue: Issue) {
  return !issue.deletedAt && !issue.isHidden && !issue.mergedIntoId && isActiveIssue(issue.status);
}

async function withDuplicatePair<T>(
  sourceId: string, targetId: string,
  work: (db: Prisma.TransactionClient, source: Issue, target: Issue) => Promise<T>,
) {
  if (sourceId === targetId) throw new ActionError(400, "Choose a different issue.");
  const parent = await getPrisma().issue.findUnique({ where: { id: sourceId }, select: { communityId: true } });
  if (!parent) throw new ActionError(404, "Issue not found.");
  return inCommunityTransaction(parent.communityId, async (db) => {
    const locked = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Issue" WHERE "communityId" = ${parent.communityId}
      AND id IN (${Prisma.join([sourceId, targetId])}) ORDER BY id FOR UPDATE
    `;
    if (locked.length !== 2) throw new ActionError(404, "Both issues must be available in this community.");
    const [source, target] = await Promise.all([
      db.issue.findUniqueOrThrow({ where: { id: sourceId } }),
      db.issue.findUniqueOrThrow({ where: { id: targetId } }),
    ]);
    return work(db, source, target);
  });
}

async function ensureMergeEligible(db: Prisma.TransactionClient, source: Issue, target: Issue) {
  if (source.status !== "OPEN" || !targetEligible(source) || !targetEligible(target)) {
    throw new ActionError(409, "An Open source can merge only into a visible active issue.");
  }
  const incoming = await db.issue.count({ where: { mergedIntoId: source.id } });
  if (incoming) throw new ActionError(409, "This issue already contains merged reports.");
}

export function suggestDuplicate(actorId: string, sourceId: string, targetId: string) {
  return withDuplicatePair(sourceId, targetId, async (db, source, target) => {
    await requireIssueAccess(db, actorId, source, true);
    await requireIssueAccess(db, actorId, target, true);
    await ensureMergeEligible(db, source, target);
    const created = await db.duplicateSuggestion.createMany({
      data: [{ sourceIssueId: sourceId, targetIssueId: targetId, suggestedById: actorId }],
      skipDuplicates: true,
    });
    if (!created.count) throw new ActionError(409, "You already suggested this duplicate.");
  });
}

export async function reviewDuplicate(adminId: string, suggestionId: string, merge: boolean, reason: string) {
  const suggestion = await getPrisma().duplicateSuggestion.findUnique({
    where: { id: suggestionId }, select: { sourceIssueId: true, targetIssueId: true },
  });
  if (!suggestion) throw new ActionError(404, "Duplicate suggestion not found.");
  return withDuplicatePair(suggestion.sourceIssueId, suggestion.targetIssueId, async (db, source, target) => {
    requireIssueAdmin(await requireIssueAccess(db, adminId, source, true));
    const current = await db.duplicateSuggestion.findUniqueOrThrow({ where: { id: suggestionId }, select: { status: true } });
    if (current.status !== "PENDING") return source.communityId;
    const now = await databaseTime(db);
    if (merge) {
      await requireIssueAccess(db, adminId, target, true);
      await ensureMergeEligible(db, source, target);
      if (!reason) throw new ActionError(400, "Enter a reason for merging the reports.");
      const [votes, ratings] = await Promise.all([
        db.upvote.findMany({ where: { issueId: source.id }, select: { userId: true, createdAt: true } }),
        db.severityRating.findMany({ where: { issueId: source.id }, select: { userId: true, level: true, createdAt: true } }),
      ]);
      if (votes.length) await db.upvote.createMany({ data: votes.map((item) => ({ ...item, issueId: target.id })), skipDuplicates: true });
      if (ratings.length) await db.severityRating.createMany({ data: ratings.map((item) => ({ ...item, issueId: target.id })), skipDuplicates: true });
      await db.comment.updateMany({ where: { issueId: source.id, originIssueId: null }, data: { originIssueId: source.id } });
      await db.comment.updateMany({ where: { issueId: source.id }, data: { issueId: target.id } });
      await db.issue.update({ where: { id: source.id }, data: { mergedIntoId: target.id } });
      await db.duplicateSuggestion.updateMany({
        where: { sourceIssueId: source.id, status: "PENDING", id: { not: suggestionId } },
        data: { status: "DISMISSED", decidedAt: now, decidedById: adminId },
      });
      await db.auditLog.create({
        data: {
          communityId: source.communityId, actorId: adminId, action: "ISSUE_MERGED", targetId: source.id, reason,
          details: { targetIssueId: target.id, sourceReporterId: source.reporterId, targetReporterId: target.reporterId },
        },
      });
      const reporters = await db.communityMembership.findMany({
        where: { communityId: source.communityId, userId: { in: [source.reporterId, target.reporterId] } },
        select: { userId: true },
      });
      if (reporters.length) {
        await db.notification.createMany({
          data: reporters.map(({ userId }) => ({
            userId, communityId: source.communityId, issueId: target.id, type: "ISSUE_MERGED", message: "Related reports were merged.",
          })),
        });
      }
    }
    await db.duplicateSuggestion.update({
      where: { id: suggestionId },
      data: { status: merge ? "ACCEPTED" : "DISMISSED", decidedById: adminId, decidedAt: now },
    });
    return source.communityId;
  });
}

export async function moderationQueue(adminId: string, communityId: string) {
  const db = getPrisma();
  await requireRole(db, adminId, communityId, "ADMIN");
  const issueScope = { communityId, deletedAt: null, mergedIntoId: null, community: { isArchived: false } };
  const common = { id: true, description: true, status: true, isHidden: true } as const;
  const [reports, hidden, suggestions, audit] = await Promise.all([
    db.report.findMany({
      where: { status: "OPEN", issue: issueScope },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, reason: true, issue: { select: common } },
    }),
    db.issue.findMany({
      where: { ...issueScope, isHidden: true },
      orderBy: [{ hiddenAt: "desc" }, { id: "desc" }],
      select: common,
    }),
    db.duplicateSuggestion.findMany({
      where: { status: "PENDING", sourceIssue: issueScope, targetIssue: issueScope },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, sourceIssue: { select: common }, targetIssue: { select: common } },
    }),
    db.auditLog.findMany({
      where: { communityId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: { id: true, action: true, createdAt: true, reason: true, actor: { select: { name: true } } },
    }),
  ]);
  return { reports, hidden, suggestions, audit };
}
