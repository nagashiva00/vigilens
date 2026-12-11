import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { ActionError } from "@/lib/errors";
import { getPrisma } from "@/lib/prisma";
import { findMembership, inCommunityTransaction, requireRole } from "@/lib/services/access";
import type { newCommunity } from "@/lib/validations/community";
import type { z } from "zod";

const previewFields = {
  id: true,
  name: true,
  typeTag: true,
  photoId: true,
  description: true,
  joinMode: true,
  isArchived: true,
  _count: { select: { memberships: true } },
} satisfies Prisma.CommunitySelect;

export async function recordCommunityVisit(userId: string, communityId: string) {
  await getPrisma().communityMembership.updateMany({
    where: { userId, communityId, community: { isArchived: false } },
    data: { lastVisitedAt: new Date() },
  });
}

export function createCommunity(userId: string, data: z.output<typeof newCommunity>) {
  return getPrisma().community.create({
    data: {
      ...data,
      createdById: userId,
      memberships: { create: { userId, role: "ADMIN" } },
    },
    select: { id: true },
  });
}

export function exploreCommunities(query: string) {
  return getPrisma().community.findMany({
    where: {
      isArchived: false,
      joinMode: { in: ["OPEN", "APPROVAL"] },
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { typeTag: { contains: query, mode: "insensitive" } },
      ],
    },
    select: previewFields,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 40,
  });
}

export async function getCommunityView(userId: string, communityId: string) {
  const db = getPrisma();
  const [membership, community] = await Promise.all([
    findMembership(db, userId, communityId),
    db.community.findUnique({ where: { id: communityId }, select: previewFields }),
  ]);
  if (!community) throw new ActionError(404, "Community not found.");
  if (community.isArchived) {
    const reader = await db.communityArchiveMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (!reader) throw new ActionError(404, "Community not found.");
    return { kind: "archived", community } as const;
  }
  if (community.joinMode === "INVITE" && !membership) return { kind: "invite" } as const;
  const pending = !membership && community.joinMode === "APPROVAL"
    ? await db.joinRequest.findFirst({
        where: { userId, communityId, pendingMarker: true },
        select: { id: true },
      })
    : null;
  return { kind: "community", community, membership, pending } as const;
}

export async function listMyCommunities(userId: string) {
  const db = getPrisma();
  const [memberships, pending, archived] = await Promise.all([
    db.communityMembership.findMany({
      where: { userId, community: { isArchived: false } },
      select: { role: true, community: { select: previewFields } },
      orderBy: [{ lastVisitedAt: { sort: "desc", nulls: "last" } }, { joinedAt: "asc" }],
    }),
    db.joinRequest.findMany({
      where: { userId, pendingMarker: true, community: { isArchived: false, joinMode: "APPROVAL" } },
      select: { id: true, community: { select: previewFields } },
      orderBy: { createdAt: "desc" },
    }),
    db.communityArchiveMember.findMany({
      where: { userId, community: { isArchived: true } },
      select: { community: { select: previewFields } },
      orderBy: { community: { archivedAt: "desc" } },
    }),
  ]);
  return { memberships, pending, archived };
}

export async function getCommunityInfo(userId: string, communityId: string) {
  const db = getPrisma();
  const membership = await requireRole(db, userId, communityId);
  const admin = membership.role === "ADMIN";
  const [community, members, requests, invite] = await Promise.all([
    db.community.findUniqueOrThrow({ where: { id: communityId }, select: previewFields }),
    db.communityMembership.findMany({
      where: { communityId },
      select: { id: true, userId: true, role: true, user: { select: { name: true } } },
      orderBy: [{ lastVisitedAt: { sort: "desc", nulls: "last" } }, { joinedAt: "asc" }, { id: "asc" }],
    }),
    admin ? db.joinRequest.findMany({
      where: { communityId, pendingMarker: true },
      select: { id: true, note: true, user: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }) : [],
    admin ? db.community.findUnique({ where: { id: communityId }, select: { inviteCode: true } }) : null,
  ]);
  if (community.isArchived) throw new ActionError(404, "Community not found.");
  return { community, members, admin, inviteCode: invite?.inviteCode, requests };
}

export function joinOpenCommunity(userId: string, communityId: string) {
  return inCommunityTransaction(communityId, async (db) => {
    const community = await db.community.findUniqueOrThrow({ where: { id: communityId } });
    if (community.isArchived || community.joinMode !== "OPEN") {
      throw new ActionError(404, "This community is unavailable for open joining.");
    }
    await ensureMembership(db, userId, communityId);
    return communityId;
  });
}

export async function joinWithInvite(userId: string, code: string) {
  const candidate = await getPrisma().community.findUnique({
    where: { inviteCode: code },
    select: { id: true },
  });
  if (!candidate) throw new ActionError(404, "This invite code is invalid or has been revoked.");
  return inCommunityTransaction(candidate.id, async (db) => {
    const community = await db.community.findUniqueOrThrow({ where: { id: candidate.id } });
    if (community.isArchived || community.inviteCode !== code) {
      throw new ActionError(404, "This invite code is invalid or has been revoked.");
    }
    await ensureMembership(db, userId, community.id);
    return community.id;
  });
}

async function ensureMembership(db: Prisma.TransactionClient, userId: string, communityId: string) {
  await db.communityMembership.upsert({
    where: { userId_communityId: { userId, communityId } },
    create: { userId, communityId, role: "MEMBER" },
    update: {},
  });
}

export function requestMembership(userId: string, communityId: string, note: string | null) {
  return inCommunityTransaction(communityId, async (db) => {
    const community = await db.community.findUniqueOrThrow({ where: { id: communityId } });
    if (community.isArchived || community.joinMode !== "APPROVAL") {
      throw new ActionError(404, "This community is unavailable for join requests.");
    }
    if (await findMembership(db, userId, communityId)) {
      throw new ActionError(409, "You already belong to this community.");
    }
    const existing = await db.joinRequest.findFirst({ where: { userId, communityId, pendingMarker: true } });
    if (existing) throw new ActionError(409, "Your request is already pending.");
    await db.joinRequest.create({
      data: { userId, communityId, note, status: "PENDING", pendingMarker: true },
    });
  });
}

export function cancelJoinRequest(userId: string, communityId: string) {
  return inCommunityTransaction(communityId, async (db) => {
    const result = await db.joinRequest.updateMany({
      where: { userId, communityId, pendingMarker: true },
      data: { status: "CANCELLED", pendingMarker: null, resolvedAt: new Date() },
    });
    if (!result.count) throw new ActionError(409, "This request is no longer pending.");
  });
}

export async function decideJoinRequest(adminId: string, requestId: string, approve: boolean) {
  const candidate = await getPrisma().joinRequest.findUnique({ where: { id: requestId }, select: { communityId: true } });
  if (!candidate) throw new ActionError(404, "Join request not found.");
  const { communityId } = candidate;
  return inCommunityTransaction(communityId, async (db) => {
    await requireRole(db, adminId, communityId, "ADMIN");
    const request = await db.joinRequest.findUnique({
      where: { id: requestId },
      include: { community: { select: { name: true, isArchived: true, joinMode: true } } },
    });
    if (!request?.pendingMarker || request.community.isArchived || request.community.joinMode !== "APPROVAL") {
      throw new ActionError(409, "This request is no longer available for review.");
    }
    if (approve) await ensureMembership(db, request.userId, communityId);
    await db.joinRequest.update({
      where: { id: requestId },
      data: {
        status: approve ? "APPROVED" : "REJECTED",
        pendingMarker: null,
        resolvedAt: new Date(),
        resolvedById: adminId,
      },
    });
    await db.auditLog.create({
      data: { communityId, actorId: adminId, targetId: requestId, action: approve ? "APPROVE_JOIN_REQUEST" : "REJECT_JOIN_REQUEST" },
    });
    await db.notification.create({
      data: {
        userId: request.userId,
        communityId,
        type: approve ? "JOIN_REQUEST_APPROVED" : "JOIN_REQUEST_REJECTED",
        message: `Your request to join ${request.community.name} was ${approve ? "approved" : "declined"}.`,
      },
    });
    return communityId;
  });
}

export function updateInvite(adminId: string, communityId: string, generate: boolean) {
  return inCommunityTransaction(communityId, async (db) => {
    await requireRole(db, adminId, communityId, "ADMIN");
    const community = await db.community.findUniqueOrThrow({ where: { id: communityId } });
    if (community.isArchived || community.joinMode !== "INVITE") {
      throw new ActionError(409, "Invite codes are managed in active invite-only communities.");
    }
    if (Boolean(community.inviteCode) === generate) return;
    await db.community.update({
      where: { id: communityId },
      data: { inviteCode: generate ? randomBytes(12).toString("hex") : null },
    });
    await db.auditLog.create({
      data: { communityId, actorId: adminId, targetId: communityId, action: generate ? "GENERATE_INVITE" : "REVOKE_INVITE" },
    });
  });
}
