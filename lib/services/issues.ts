import "server-only";
import type { Issue, Prisma, SeverityLevel } from "@/generated/prisma/client";
import { ActionError } from "@/lib/errors";
import { isClosedIssue } from "@/lib/issue-rules";
import { getPrisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { inCommunityTransaction, requireOwner, requireRole } from "@/lib/services/access";
import { assertOriginalIssue, databaseTime, inIssueTransaction, requireIssueAccess } from "@/lib/services/issue-access";
import { assertMediaLimits, claimUploads } from "@/lib/services/issue-media";
import type { editedIssue, newIssue } from "@/lib/validations/issue";
import type { z } from "zod";

export async function createIssue(actorId: string, communityId: string, input: z.output<typeof newIssue>) {
  await enforceRateLimit("newIssue", actorId);
  return inCommunityTransaction(communityId, async (db) => {
    await requireRole(db, actorId, communityId);
    const community = await db.community.findUniqueOrThrow({ where: { id: communityId }, select: { isArchived: true } });
    if (community.isArchived) throw new ActionError(409, "This community is archived.");
    const key = { reporterId: actorId, communityId, requestKey: input.requestKey };
    const existing = await db.issue.findUnique({
      where: { reporterId_communityId_requestKey: key }, select: { id: true },
    });
    if (existing) return existing.id;
    const now = await databaseTime(db);
    const uploads = await claimUploads(db, {
      actorId, communityId, issueId: null, draftKey: input.requestKey, purpose: "ISSUE",
    }, input.uploadIds, now);
    assertMediaLimits(uploads);
    const issue = await db.issue.create({
      data: {
        ...key, description: input.description, locationText: input.locationText,
        locationLat: input.coordinates?.lat, locationLng: input.coordinates?.lng,
        createdAt: now, severityRatings: { create: { level: input.severity, userId: actorId } },
        statusHistory: { create: { toStatus: "OPEN", changedById: actorId, changedAt: now } },
        media: { createMany: { data: uploads.map(({ id }, order) => ({ uploadId: id, order })) } },
      },
      select: { id: true },
    });
    return issue.id;
  });
}

async function ownedOpenIssue(db: Prisma.TransactionClient, actorId: string, issue: Issue, revision: Date) {
  await requireIssueAccess(db, actorId, issue, true);
  requireOwner(actorId, issue.reporterId);
  assertOriginalIssue(issue);
  if (issue.status !== "OPEN" || issue.updatedAt.getTime() !== revision.getTime()) {
    throw new ActionError(409, "This issue changed. Refresh it before making another edit.");
  }
}

export function editIssue(actorId: string, issueId: string, revision: Date, input: z.output<typeof editedIssue>) {
  return inIssueTransaction(issueId, async (db, issue) => {
    await ownedOpenIssue(db, actorId, issue, revision);
    if (issue.isHidden) throw new ActionError(409, "A hidden issue cannot be edited.");
    const now = await databaseTime(db);
    const existing = await db.issueMedia.findMany({
      where: { issueId }, select: { order: true, uploadId: true, issueUpdateId: true, upload: { select: { type: true } } },
    });
    const removed = new Set(input.removedUploadIds);
    const deleting = existing.filter(({ uploadId, issueUpdateId }) => !issueUpdateId && removed.has(uploadId));
    if (deleting.length !== removed.size) throw new ActionError(409, "One or more attachments changed. Refresh the issue before editing.");
    const retained = existing.filter(({ uploadId }) => !removed.has(uploadId));
    const uploads = await claimUploads(db, {
      actorId, communityId: issue.communityId, issueId, draftKey: input.draftKey, purpose: "ISSUE",
    }, input.uploadIds, now);
    assertMediaLimits([...retained.map(({ upload }) => upload), ...uploads]);
    if (deleting.length) {
      const ids = deleting.map(({ uploadId }) => uploadId);
      await db.issueMedia.deleteMany({ where: { issueId, uploadId: { in: ids } } });
      await db.mediaUpload.updateMany({ where: { id: { in: ids } }, data: { attachedAt: null, expiresAt: now } });
    }
    const first = Math.max(-1, ...retained.map(({ order }) => order)) + 1;
    await db.issue.update({
      where: { id: issueId },
      data: {
        description: input.description, locationText: input.locationText,
        locationLat: input.coordinates?.lat ?? null, locationLng: input.coordinates?.lng ?? null,
        media: { createMany: { data: uploads.map(({ id }, index) => ({ uploadId: id, order: first + index })) } },
      },
    });
  });
}

export function deleteOpenIssue(actorId: string, issueId: string, revision: Date) {
  return inIssueTransaction(issueId, async (db, issue) => {
    await ownedOpenIssue(db, actorId, issue, revision);
    await db.issue.update({ where: { id: issueId }, data: { deletedAt: await databaseTime(db) } });
    return issue.communityId;
  });
}

export function appendIssueUpdate(actorId: string, issueId: string, content: string, draftKey: string, uploadIds: string[]) {
  return inIssueTransaction(issueId, async (db, issue) => {
    await requireIssueAccess(db, actorId, issue, true);
    requireOwner(actorId, issue.reporterId);
    assertOriginalIssue(issue);
    if (issue.status === "OPEN" || isClosedIssue(issue.status)) {
      throw new ActionError(409, "Updates are available once an issue is acknowledged and before it closes.");
    }
    const now = await databaseTime(db);
    const uploads = await claimUploads(db, {
      actorId, communityId: issue.communityId, issueId, draftKey, purpose: "UPDATE",
    }, uploadIds, now);
    const existing = await db.issueMedia.findMany({
      where: { issueId }, select: { order: true, upload: { select: { type: true } } },
    });
    assertMediaLimits([...uploads, ...existing.map(({ upload }) => upload)]);
    const update = await db.issueUpdate.create({ data: { issueId, authorId: actorId, content, createdAt: now } });
    const first = Math.max(-1, ...existing.map(({ order }) => order)) + 1;
    if (uploads.length) {
      await db.issueMedia.createMany({
        data: uploads.map(({ id }, index) => ({ issueId, issueUpdateId: update.id, uploadId: id, order: first + index })),
      });
    }
  });
}

async function requireParticipation(db: Prisma.TransactionClient, actorId: string, issue: Issue) {
  await requireIssueAccess(db, actorId, issue, true);
  assertOriginalIssue(issue);
  if (issue.isHidden || isClosedIssue(issue.status)) {
    throw new ActionError(409, "This issue no longer accepts contributions.");
  }
}

export function setIssueUpvote(actorId: string, issueId: string, upvoted: boolean) {
  return inIssueTransaction(issueId, async (db, issue) => {
    await requireParticipation(db, actorId, issue);
    const key = { issueId, userId: actorId };
    if (upvoted) {
      await db.upvote.upsert({ where: { issueId_userId: key }, create: key, update: {} });
    } else {
      await db.upvote.deleteMany({ where: key });
    }
    return db.upvote.count({ where: { issueId } });
  });
}

export function setIssueSeverity(actorId: string, issueId: string, level: SeverityLevel) {
  return inIssueTransaction(issueId, async (db, issue) => {
    await requireParticipation(db, actorId, issue);
    const key = { issueId, userId: actorId };
    await db.severityRating.upsert({ where: { issueId_userId: key }, create: { ...key, level }, update: { level } });
  });
}

export async function addIssueComment(actorId: string, issueId: string, content: string) {
  await enforceRateLimit("comment", actorId);
  return inIssueTransaction(issueId, async (db, issue) => {
    await requireParticipation(db, actorId, issue);
    await db.comment.create({ data: { issueId, authorId: actorId, content } });
  });
}

export async function changeIssueComment(actorId: string, commentId: string, content: string | null) {
  const parent = await getPrisma().comment.findUnique({ where: { id: commentId }, select: { issueId: true } });
  if (!parent) throw new ActionError(404, "Comment not found.");
  return inIssueTransaction(parent.issueId, async (db, issue) => {
    await requireIssueAccess(db, actorId, issue, true);
    assertOriginalIssue(issue);
    const comment = await db.comment.findFirst({ where: { id: commentId, issueId: issue.id } });
    if (!comment) throw new ActionError(404, "Comment not found.");
    requireOwner(actorId, comment.authorId);
    if (content === null) await db.comment.delete({ where: { id: commentId } });
    else await db.comment.update({ where: { id: commentId }, data: { content } });
  });
}
