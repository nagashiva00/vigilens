import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { IssueStatus } from "@/generated/prisma/client";
import { DEFAULT_DELAY_MS, FEEDBACK_WINDOW_MS } from "@/lib/constants";
import { getIssueDelay } from "@/lib/delay-rules";
import { ActionError } from "@/lib/errors";
import { ACTIVE_ISSUE_STATUSES, CLOSED_ISSUE_STATUSES } from "@/lib/issue-rules";
import { getPrisma } from "@/lib/prisma";
import { requireRole } from "@/lib/services/access";
import { requireIssueAccess } from "@/lib/services/issue-access";

export type FeedSection = "active" | "delayed" | "resolved" | "closed";
export type FeedSort = "recent" | "severity" | "upvotes";
type Scope = { communityId: string; section: FeedSection; status?: IssueStatus } | { home: "open" | "updates" };

const pageSize = 20;

export function visibleIssueWhere(actorId: string): Prisma.IssueWhereInput {
  return {
    deletedAt: null,
    AND: [
      { OR: [
        { community: { isArchived: false, memberships: { some: { userId: actorId } } } },
        { community: { isArchived: true, archiveReaders: { some: { userId: actorId } } } },
      ] },
      { OR: [
        { isHidden: false },
        { reporterId: actorId, community: { memberships: { some: { userId: actorId } } } },
        { community: { memberships: { some: { userId: actorId, role: "ADMIN" } } } },
      ] },
    ],
  };
}

const mediaSelect = {
  uploadId: true,
  upload: { select: { type: true } },
} satisfies Prisma.IssueMediaSelect;

const cardSelect = {
  id: true, communityId: true, reporterId: true, description: true, locationText: true,
  status: true, isHidden: true, createdAt: true,
  community: { select: { name: true, isArchived: true } },
  media: { orderBy: { order: "asc" }, take: 1, select: mediaSelect },
  attempts: { orderBy: { attemptNumber: "desc" }, take: 1, select: { attemptNumber: true, resolvedAt: true } },
  statusHistory: {
    orderBy: [{ changedAt: "asc" }, { id: "asc" }],
    select: { toStatus: true, changedAt: true, deadlines: { orderBy: [{ effectiveAt: "asc" }, { id: "asc" }], select: { effectiveAt: true, deadline: true } } },
  },
  _count: { select: { media: true } },
} satisfies Prisma.IssueSelect;

const severityCase = Prisma.sql`CASE r.level WHEN 'MINOR' THEN 1 WHEN 'MODERATE' THEN 2 WHEN 'MAJOR' THEN 3 ELSE 4 END`;

export type IssueStats = { median: number; ratings: number; votes: number; comments: number };
type Ranked = IssueStats & { id: string };
type Stays = Prisma.IssueGetPayload<{ select: typeof cardSelect }>["statusHistory"];
export type IssueCardData = Omit<Prisma.IssueGetPayload<{ select: typeof cardSelect }>, "statusHistory"> & {
  stats: IssueStats;
  hasUpvoted: boolean;
  delay: ReturnType<typeof getIssueDelay>;
  evaluatedAt: Date;
};

function statusesFor(scope: Scope) {
  if ("home" in scope) return scope.home === "open" ? ["OPEN"] : ["ACKNOWLEDGED", "IN_PROGRESS", "RESOLVED"];
  if (scope.section === "resolved") return ["RESOLVED"];
  if (scope.section === "closed") return [...CLOSED_ISSUE_STATUSES];
  if (scope.section === "active" && scope.status && ACTIVE_ISSUE_STATUSES.some((value) => value === scope.status)) return [scope.status];
  return [...ACTIVE_ISSUE_STATUSES];
}

function deriveCard<T extends { statusHistory: Stays; status: IssueStatus }>(
  { statusHistory, ...issue }: T, stats: IssueStats, hasUpvoted: boolean, now: Date,
) {
  return { ...issue, stats, hasUpvoted, evaluatedAt: now, delay: getIssueDelay(statusHistory, issue.status, now) };
}

export async function issueFeed(actorId: string, scope: Scope, sort: FeedSort, cursor?: string) {
  const db = getPrisma();
  const now = new Date();
  const delayed = "communityId" in scope && scope.section === "delayed";
  const ordering = delayed ? Prisma.sql`ROUND(median) DESC, deadline ASC, votes DESC, id ASC`
    : sort === "severity" ? Prisma.sql`median DESC, votes DESC, "createdAt" DESC, id DESC`
    : sort === "upvotes" ? Prisma.sql`votes DESC, "createdAt" DESC, id DESC`
    : Prisma.sql`"createdAt" DESC, id DESC`;
  const optionalHomeWindow = "home" in scope && scope.home === "updates"
    ? Prisma.sql`AND (i.status <> 'RESOLVED' OR EXISTS (
          SELECT 1 FROM "Attempt" a WHERE a."issueId" = i.id AND a."reopenedAt" IS NULL
          AND a."resolvedAt" > ${new Date(now.getTime() - FEEDBACK_WINDOW_MS)}
        ))`
    : Prisma.empty;
  const latestStay = delayed ? Prisma.sql`
    CROSS JOIN LATERAL (
      SELECT h.id, h."changedAt" FROM "IssueStatusHistory" h WHERE h."issueId" = i.id AND h."toStatus" = i.status
      ORDER BY h."changedAt" DESC, h.id DESC LIMIT 1
    ) stay
    LEFT JOIN LATERAL (
      SELECT d.deadline FROM "IssueDeadline" d WHERE d."stayId" = stay.id
      ORDER BY d."effectiveAt" DESC, d.id DESC LIMIT 1
    ) estimate ON TRUE` : Prisma.empty;
  const deadline = delayed
    ? Prisma.sql`COALESCE(estimate.deadline, stay."changedAt" + (${DEFAULT_DELAY_MS} * INTERVAL '1 millisecond'))`
    : Prisma.sql`NULL::timestamp`;
  const ranked = await db.$queryRaw<Ranked[]>`
    WITH matching AS (
      SELECT i.id, i."createdAt", ${deadline} AS deadline,
        (SELECT COALESCE(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ${severityCase}), 1) FROM "SeverityRating" r WHERE r."issueId" = i.id) AS median,
        (SELECT COUNT(*)::int FROM "SeverityRating" r WHERE r."issueId" = i.id) AS ratings,
        (SELECT COUNT(*)::int FROM "Upvote" uv WHERE uv."issueId" = i.id) AS votes,
        (SELECT COUNT(*)::int FROM "Comment" comment WHERE comment."issueId" = i.id) AS comments
      FROM "Issue" i
      JOIN "Community" c ON c.id = i."communityId"
      LEFT JOIN "CommunityMembership" m ON m."communityId" = c.id AND m."userId" = ${actorId}
      ${latestStay}
      WHERE i."deletedAt" IS NULL AND i."mergedIntoId" IS NULL
        AND ((NOT c."isArchived" AND m.id IS NOT NULL) OR
             (c."isArchived" AND EXISTS(SELECT 1 FROM "CommunityArchiveMember" ar WHERE ar."communityId" = c.id AND ar."userId" = ${actorId})))
        AND (NOT i."isHidden" OR m.role = 'ADMIN' OR (m.id IS NOT NULL AND i."reporterId" = ${actorId}))
        AND i.status::text IN (${Prisma.join(statusesFor(scope))})
        ${"communityId" in scope ? Prisma.sql`AND c.id = ${scope.communityId}` : Prisma.sql`AND NOT c."isArchived"`}
        ${delayed ? Prisma.sql`AND ${deadline} <= ${now}` : Prisma.empty}
        ${optionalHomeWindow}
    ), ranking AS (
      SELECT *, ROW_NUMBER() OVER (ORDER BY ${ordering}) AS position FROM matching
    )
    SELECT id, median, ratings, votes, comments FROM ranking
    WHERE position > COALESCE((SELECT position FROM ranking WHERE id = ${cursor ?? ""}), 0)
    ORDER BY position LIMIT ${pageSize + 1}
  `;
  if (!ranked.length) return { cards: [] as IssueCardData[], nextCursor: undefined };
  const chosen = ranked.slice(0, pageSize);
  const ids = chosen.map(({ id }) => id);
  const [issues, upvotes] = await Promise.all([
    db.issue.findMany({ where: { ...visibleIssueWhere(actorId), id: { in: ids }, mergedIntoId: null }, select: cardSelect }),
    db.upvote.findMany({ where: { issueId: { in: ids }, userId: actorId }, select: { issueId: true } }),
  ]);
  const byId = new Map(issues.map((issue) => [issue.id, issue]));
  const voted = new Set(upvotes.map(({ issueId }) => issueId));
  const cards = chosen.flatMap(({ id, ...stats }) => {
    const issue = byId.get(id);
    return issue ? [deriveCard(issue, stats, voted.has(id), now)] : [];
  });
  return { cards, nextCursor: ranked.length > pageSize ? cards.at(-1)?.id : undefined };
}

export async function issueDetailsFor(actorId: string, communityId: string, issueId: string) {
  const db = getPrisma();
  const scope = await db.issue.findFirst({ where: { id: issueId, communityId } });
  if (!scope) throw new ActionError(404, "Issue not found.");
  const access = await requireIssueAccess(db, actorId, scope);
  const issue = await db.issue.findFirst({
    where: { ...visibleIssueWhere(actorId), id: issueId, communityId },
    select: {
      ...cardSelect,
      updatedAt: true, locationLat: true, locationLng: true, notActionableReason: true, inProgressEstimatedAt: true,
      mergedInto: { select: { id: true } },
      reporter: { select: { name: true } },
      media: { orderBy: { order: "asc" }, select: mediaSelect },
      updates: { orderBy: { createdAt: "asc" }, select: { id: true, content: true, createdAt: true, media: { select: mediaSelect } } },
      comments: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, content: true, authorId: true, originIssueId: true, createdAt: true, updatedAt: true, author: { select: { name: true } } },
      },
      attempts: {
        orderBy: { attemptNumber: "desc" },
        select: {
          id: true, attemptNumber: true, resolutionNote: true, resolvedAt: true, reopenReason: true,
          media: { orderBy: { order: "asc" }, select: { uploadId: true } },
          ratings: { where: { userId: actorId }, select: { level: true, comment: true } },
          flags: { where: access.admin ? {} : { userId: actorId }, select: { reason: true, userId: true } },
          _count: { select: { ratings: true, flags: true } },
        },
      },
    },
  });
  if (!issue) throw new ActionError(404, "Issue not found.");
  const [totals, vote, rating, merged] = await Promise.all([
    db.$queryRaw<IssueStats[]>`SELECT
      (SELECT COALESCE(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ${severityCase}), 1) FROM "SeverityRating" r WHERE r."issueId" = ${issueId}) AS median,
      (SELECT COUNT(*)::int FROM "SeverityRating" r WHERE r."issueId" = ${issueId}) AS ratings,
      (SELECT COUNT(*)::int FROM "Upvote" uv WHERE uv."issueId" = ${issueId}) AS votes,
      (SELECT COUNT(*)::int FROM "Comment" comment WHERE comment."issueId" = ${issueId}) AS comments`,
    db.upvote.findUnique({ where: { issueId_userId: { issueId, userId: actorId } }, select: { id: true } }),
    db.severityRating.findUnique({ where: { issueId_userId: { issueId, userId: actorId } }, select: { level: true } }),
    issue.mergedInto ? db.issue.findFirst({
      where: { ...visibleIssueWhere(actorId), id: issue.mergedInto.id, communityId }, select: { id: true },
    }) : null,
  ]);
  return {
    ...deriveCard(issue, totals[0], Boolean(vote), new Date()),
    mergedInto: merged, isMerged: Boolean(issue.mergedInto), actorRating: rating?.level, ...access,
  };
}

export async function suggestIssues(actorId: string, communityId: string, description: string, excludeId?: string) {
  const db = getPrisma();
  await requireRole(db, actorId, communityId);
  const terms = [...new Set(description.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])].slice(0, 8);
  if (!terms.length) return [];
  const hits = await db.issue.findMany({
    where: {
      communityId, community: { isArchived: false },
      status: { in: [...ACTIVE_ISSUE_STATUSES] }, mergedIntoId: null, deletedAt: null,
      isHidden: false, id: excludeId ? { not: excludeId } : undefined,
      OR: terms.map((term) => ({ description: { contains: term, mode: "insensitive" } })),
    },
    select: { id: true, description: true, status: true, createdAt: true, _count: { select: { upvotes: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 40,
  });
  const score = (content: string) => terms.filter((term) => content.toLowerCase().includes(term)).length;
  return hits.sort((left, right) => score(right.description) - score(left.description) || right._count.upvotes - left._count.upvotes).slice(0, 4);
}

export async function communityActivity(actorId: string) {
  const items = await getPrisma().$queryRaw<{ communityId: string; unread: number; latest: Date }[]>`
    SELECT m."communityId", COUNT(i.id) FILTER (WHERE i."createdAt" > COALESCE(m."lastVisitedAt", m."joinedAt"))::int AS unread,
      GREATEST(COALESCE(m."lastVisitedAt", m."joinedAt"), MAX(i."createdAt")) AS latest
    FROM "CommunityMembership" m
    JOIN "Community" c ON c.id = m."communityId" AND NOT c."isArchived"
    LEFT JOIN "Issue" i ON i."communityId" = c.id AND NOT i."isHidden" AND i."deletedAt" IS NULL AND i."mergedIntoId" IS NULL
    WHERE m."userId" = ${actorId}
    GROUP BY m.id
  `;
  return new Map(items.map((item) => [item.communityId, item]));
}
