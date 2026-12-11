import "server-only";
import type { DissolvePoll, Prisma, Role, VoteChoice } from "@/generated/prisma/client";
import type { z } from "zod";
import { DISSOLVE_COOLDOWN_MS, DISSOLVE_POLL_DURATION_MS } from "@/lib/constants";
import { ActionError } from "@/lib/errors";
import { getPrisma } from "@/lib/prisma";
import { findMembership, inCommunityTransaction, requireRole } from "@/lib/services/access";
import { dissolveOutcome, dissolveQuorum } from "@/lib/services/poll-rules";
import { claimUploads } from "@/lib/services/issue-media";
import type { communityDetails } from "@/lib/validations/community";

async function activeCommunity(db: Prisma.TransactionClient, communityId: string) {
  const community = await db.community.findUniqueOrThrow({ where: { id: communityId } });
  if (community.isArchived) throw new ActionError(409, "This community is archived.");
  return community;
}

export function editCommunity(adminId: string, communityId: string, data: z.output<typeof communityDetails>) {
  return inCommunityTransaction(communityId, async (db) => {
    await requireRole(db, adminId, communityId, "ADMIN");
    await activeCommunity(db, communityId);
    await db.community.update({ where: { id: communityId }, data });
    await db.auditLog.create({
      data: { communityId, actorId: adminId, targetId: communityId, action: "EDIT_COMMUNITY" },
    });
  });
}

export function updateCommunityPhoto(adminId: string, communityId: string, photo: { id: string; draftKey: string } | null) {
  return inCommunityTransaction(communityId, async (db) => {
    await requireRole(db, adminId, communityId, "ADMIN");
    const community = await activeCommunity(db, communityId);
    const now = new Date();
    if (photo) {
      await claimUploads(db, { actorId: adminId, communityId, issueId: null, draftKey: photo.draftKey, purpose: "COMMUNITY" }, [photo.id], now);
    }
    await db.community.update({ where: { id: communityId }, data: { photoId: photo?.id ?? null } });
    if (community.photoId) {
      await db.mediaUpload.updateMany({ where: { id: community.photoId, communityId, purpose: "COMMUNITY" }, data: { attachedAt: null, expiresAt: now } });
    }
    await db.auditLog.create({ data: { communityId, actorId: adminId, targetId: communityId, action: "EDIT_COMMUNITY" } });
  });
}

async function setRole(db: Prisma.TransactionClient, communityId: string, actorId: string, targetId: string, role: Role, reason?: string) {
  await db.communityMembership.update({
    where: { userId_communityId: { userId: targetId, communityId } },
    data: { role },
  });
  await db.auditLog.create({
    data: { communityId, actorId, targetId, action: role === "ADMIN" ? "PROMOTE_MEMBER" : "DEMOTE_ADMIN", reason },
  });
  await db.notification.create({
    data: {
      communityId, userId: targetId, type: "ROLE_CHANGED",
      message: role === "ADMIN" ? "You’re now a community administrator." : "Your community role changed to member.",
    },
  });
}

async function promoteSuccessor(db: Prisma.TransactionClient, communityId: string, adminId: string, successorId?: string) {
  if (!successorId || successorId === adminId) {
    throw new ActionError(400, "Choose a member to become administrator first.");
  }
  const successor = await findMembership(db, successorId, communityId);
  if (!successor || successor.role !== "MEMBER") {
    throw new ActionError(409, "Your selected successor is no longer eligible.");
  }
  await setRole(db, communityId, adminId, successorId, "ADMIN", "Administrator handoff");
}

export function changeCommunityRole(adminId: string, communityId: string, targetId: string, role: Role, successorId?: string) {
  return inCommunityTransaction(communityId, async (db) => {
    await requireRole(db, adminId, communityId, "ADMIN");
    await activeCommunity(db, communityId);
    const target = await findMembership(db, targetId, communityId);
    if (!target) throw new ActionError(404, "Member not found.");
    if (target.role === role) return;
    if (role === "MEMBER") {
      const admins = await db.communityMembership.count({ where: { communityId, role: "ADMIN" } });
      if (admins === 1) await promoteSuccessor(db, communityId, adminId, successorId);
    }
    await setRole(db, communityId, adminId, targetId, role);
  });
}

export function removeMember(adminId: string, communityId: string, targetId: string, reason: string) {
  return inCommunityTransaction(communityId, async (db) => {
    await requireRole(db, adminId, communityId, "ADMIN");
    await activeCommunity(db, communityId);
    if (adminId === targetId) throw new ActionError(400, "Use Leave community to remove your own membership.");
    if (!reason.trim()) throw new ActionError(400, "Enter a reason for removal.");
    const removed = await db.communityMembership.deleteMany({ where: { communityId, userId: targetId } });
    if (!removed.count) throw new ActionError(404, "Member not found.");
    await db.auditLog.create({
      data: { communityId, actorId: adminId, targetId, action: "REMOVE_MEMBER", reason },
    });
    await db.notification.create({
      data: { communityId, userId: targetId, type: "MEMBER_REMOVED", message: "An administrator removed you from the community." },
    });
  });
}

export function leaveCommunity(userId: string, communityId: string, successorId?: string) {
  return inCommunityTransaction(communityId, async (db) => {
    const membership = await requireRole(db, userId, communityId);
    await activeCommunity(db, communityId);
    const memberCount = await db.communityMembership.count({ where: { communityId } });
    if (memberCount === 1) {
      const now = new Date();
      await archiveCommunity(db, communityId, [userId], now);
      const poll = await db.dissolvePoll.findFirst({ where: { communityId, activeMarker: true } });
      if (poll) await settlePoll(db, poll, now, [], "Last member left");
      await db.auditLog.create({
        data: { communityId, actorId: userId, targetId: communityId, action: "ARCHIVE_EMPTY_COMMUNITY", reason: "Last member left" },
      });
    } else if (membership.role === "ADMIN") {
      const adminCount = await db.communityMembership.count({ where: { communityId, role: "ADMIN" } });
      if (adminCount === 1) await promoteSuccessor(db, communityId, userId, successorId);
    }
    await db.communityMembership.delete({ where: { id: membership.id } });
    await db.auditLog.create({
      data: { communityId, actorId: userId, targetId: userId, action: "LEAVE_COMMUNITY" },
    });
  });
}

async function archiveCommunity(db: Prisma.TransactionClient, communityId: string, readerIds: string[], now: Date) {
  await db.community.update({
    where: { id: communityId },
    data: { isArchived: true, archivedAt: now, inviteCode: null },
  });
  await db.communityArchiveMember.createMany({
    data: readerIds.map((userId) => ({ communityId, userId })),
    skipDuplicates: true,
  });
  await db.joinRequest.updateMany({
    where: { communityId, pendingMarker: true },
    data: { pendingMarker: null, status: "CANCELLED", resolvedAt: now },
  });
}

export function proposeDissolvePoll(adminId: string, communityId: string) {
  return inCommunityTransaction(communityId, async (db) => {
    await requireRole(db, adminId, communityId, "ADMIN");
    await activeCommunity(db, communityId);
    const [members, active, lastFailure] = await Promise.all([
      db.communityMembership.findMany({ where: { communityId }, select: { userId: true } }),
      db.dissolvePoll.findFirst({ where: { communityId, activeMarker: true }, select: { id: true } }),
      db.dissolvePoll.findFirst({ where: { communityId, status: "FAILED" }, orderBy: { resolvedAt: "desc" } }),
    ]);
    const now = new Date();
    if (active) throw new ActionError(409, "A dissolve poll is already awaiting its outcome.");
    if (members.length < 2) throw new ActionError(400, "At least two members are required to start a poll.");
    if (lastFailure?.resolvedAt && lastFailure.resolvedAt.getTime() + DISSOLVE_COOLDOWN_MS > now.getTime()) {
      throw new ActionError(409, "Wait seven days after the last poll failed before proposing another.");
    }
    const poll = await db.dissolvePoll.create({
      data: {
        communityId, proposedById: adminId, startedAt: now,
        endsAt: new Date(now.getTime() + DISSOLVE_POLL_DURATION_MS),
        status: "ACTIVE", activeMarker: true, eligibleCount: members.length,
        requiredVotes: dissolveQuorum(members.length),
        electorate: { createMany: { data: members } },
      },
    });
    await db.auditLog.create({
      data: { communityId, actorId: adminId, targetId: poll.id, action: "PROPOSE_DISSOLVE" },
    });
    await db.notification.createMany({
      data: members.map(({ userId }) => ({
        userId, communityId, type: "DISSOLVE_POLL_PROPOSED", message: "A seven-day poll to dissolve the community is open.",
      })),
    });
  });
}

export function voteOnDissolvePoll(userId: string, communityId: string, pollId: string, vote: VoteChoice) {
  return inCommunityTransaction(communityId, async (db) => {
    await requireRole(db, userId, communityId);
    await activeCommunity(db, communityId);
    const poll = await db.dissolvePoll.findFirst({ where: { id: pollId, communityId } });
    if (!poll) throw new ActionError(404, "Poll not found.");
    const now = new Date();
    if (poll.status !== "ACTIVE" || poll.endsAt <= now) throw new ActionError(409, "Voting has closed.");
    const voter = await db.dissolvePollElector.findUnique({ where: { pollId_userId: { pollId, userId } } });
    if (!voter) throw new ActionError(403, "Only members in the original electorate can vote.");
    await db.dissolvePollVote.upsert({
      where: { pollId_userId: { pollId, userId } },
      create: { pollId, userId, vote, votedAt: now },
      update: { vote, votedAt: now },
    });
  });
}

export function listDuePolls(now: Date, limit: number) {
  return getPrisma().dissolvePoll.findMany({
    where: { status: "ACTIVE", endsAt: { lte: now } },
    orderBy: [{ endsAt: "asc" }, { id: "asc" }],
    take: limit,
    select: { id: true, communityId: true },
  });
}

export function finalizeDissolvePoll(pollId: string, communityId: string, now: Date) {
  return inCommunityTransaction(communityId, async (db) => {
    const poll = await db.dissolvePoll.findFirst({
      where: { id: pollId, communityId, status: "ACTIVE", endsAt: { lte: now } },
    });
    if (!poll) return false;
    const members = await db.communityMembership.findMany({ where: { communityId }, select: { userId: true } });
    await settlePoll(db, poll, now, members.map(({ userId }) => userId));
    return true;
  });
}

async function settlePoll(db: Prisma.TransactionClient, poll: DissolvePoll, now: Date, memberIds: string[], failureReason?: string) {
  const totals = await db.dissolvePollVote.groupBy({
    by: ["vote"], where: { pollId: poll.id }, _count: { _all: true },
  });
  const yes = totals.find(({ vote }) => vote === "YES")?._count._all ?? 0;
  const no = totals.find(({ vote }) => vote === "NO")?._count._all ?? 0;
  const { status, reason } = failureReason
    ? { status: "FAILED" as const, reason: failureReason }
    : dissolveOutcome(poll.requiredVotes, yes, no);
  if (status === "PASSED") await archiveCommunity(db, poll.communityId, memberIds, now);
  await db.dissolvePoll.update({
    where: { id: poll.id }, data: { status, activeMarker: null, resolvedAt: now },
  });
  await db.auditLog.create({
    data: {
      communityId: poll.communityId, actorId: null, targetId: poll.id,
      action: "FINALIZE_DISSOLVE",
      reason,
      details: { electorate: poll.eligibleCount, quorum: poll.requiredVotes, yes, no, status },
    },
  });
  if (memberIds.length) {
    await db.notification.createMany({
      data: memberIds.map((userId) => ({
        communityId: poll.communityId, userId,
        type: status === "PASSED" ? "DISSOLVE_POLL_PASSED" : "DISSOLVE_POLL_FAILED",
        message: status === "PASSED" ? "The dissolve poll passed. The community is archived." : `The dissolve poll failed. ${reason}.`,
      })),
    });
  }
}

export function getActivePoll(userId: string, communityId: string) {
  return inCommunityTransaction(communityId, async (db) => {
    await requireRole(db, userId, communityId);
    await activeCommunity(db, communityId);
    const poll = await db.dissolvePoll.findFirst({
      where: { communityId, activeMarker: true },
      select: {
        id: true, endsAt: true, eligibleCount: true, requiredVotes: true,
        electorate: { where: { userId }, select: { vote: { select: { vote: true } } } },
      },
    });
    if (!poll) return null;
    return {
      id: poll.id, endsAt: poll.endsAt,
      eligibleCount: poll.eligibleCount, requiredVotes: poll.requiredVotes,
      eligible: poll.electorate.length > 0, vote: poll.electorate[0]?.vote?.vote,
    };
  });
}
