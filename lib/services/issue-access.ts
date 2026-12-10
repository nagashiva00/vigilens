import "server-only";
import type { Issue, Prisma } from "@/generated/prisma/client";
import { ActionError } from "@/lib/errors";
import { getPrisma } from "@/lib/prisma";
import { findMembership, inCommunityTransaction } from "@/lib/services/access";

type Scope = Pick<Issue, "communityId" | "reporterId" | "deletedAt" | "isHidden">;

export async function requireIssueAccess(db: Prisma.TransactionClient, actorId: string, issue: Scope, write = false) {
  if (issue.deletedAt) throw new ActionError(404, "Issue not found.");
  const [community, membership] = await Promise.all([
    db.community.findUnique({ where: { id: issue.communityId }, select: { isArchived: true } }),
    findMembership(db, actorId, issue.communityId),
  ]);
  const admin = membership?.role === "ADMIN";
  if (!community || (issue.isHidden && !admin && !(membership && issue.reporterId === actorId))) {
    throw new ActionError(404, "Issue not found.");
  }
  if (community.isArchived) {
    const archive = await db.communityArchiveMember.findUnique({
      where: { communityId_userId: { communityId: issue.communityId, userId: actorId } },
    });
    if (!archive) throw new ActionError(404, "Issue not found.");
    if (write) throw new ActionError(409, "This community is archived.");
  } else if (!membership) {
    throw new ActionError(404, "Issue not found.");
  }
  return { admin, archived: community.isArchived };
}

export function requireIssueAdmin(access: { admin: boolean }) {
  if (!access.admin) throw new ActionError(403, "An administrator must perform this action.");
}

export function assertOriginalIssue(issue: Pick<Issue, "mergedIntoId">) {
  if (issue.mergedIntoId) throw new ActionError(409, "This report has been merged.");
}

export async function inIssueTransaction<T>(
  issueId: string,
  work: (db: Prisma.TransactionClient, issue: Issue) => Promise<T>,
) {
  const issues = getPrisma().issue;
  const base = await issues.findUnique({ where: { id: issueId }, select: { communityId: true } });
  if (!base) throw new ActionError(404, "Issue not found.");
  return inCommunityTransaction(base.communityId, async (db) => {
    await db.$queryRaw`SELECT id FROM "Issue" WHERE id = ${issueId} FOR UPDATE`;
    const issue = await db.issue.findUnique({ where: { id: issueId } });
    if (!issue) throw new ActionError(404, "Issue not found.");
    return work(db, issue);
  });
}

export async function databaseTime(db: Prisma.TransactionClient) {
  const [clock] = await db.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  return clock.now;
}
