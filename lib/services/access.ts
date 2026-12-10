import "server-only";
import type { Prisma, Role } from "@/generated/prisma/client";
import { ActionError } from "@/lib/errors";
import { getPrisma } from "@/lib/prisma";

export function findMembership(db: Prisma.TransactionClient, userId: string, communityId: string) {
  return db.communityMembership.findUnique({
    where: { userId_communityId: { userId, communityId } },
  });
}

export async function requireRole(
  db: Prisma.TransactionClient,
  userId: string,
  communityId: string,
  minimum: Role = "MEMBER",
) {
  const membership = await findMembership(db, userId, communityId);
  if (!membership) throw new ActionError(404, "Community not found.");
  if (minimum === "ADMIN" && membership.role !== "ADMIN") {
    throw new ActionError(403, "An administrator must perform this action.");
  }
  return membership;
}

export function requireOwner(userId: string, ownerId: string) {
  if (userId !== ownerId) throw new ActionError(403, "You don’t have permission to do that.");
}

// Use the same row lock for writes that change access or depend on current access.
export function inCommunityTransaction<T>(
  communityId: string,
  work: (db: Prisma.TransactionClient) => Promise<T>,
) {
  return getPrisma().$transaction(async (db) => {
    const locked = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Community" WHERE id = ${communityId} FOR UPDATE
    `;
    if (!locked.length) throw new ActionError(404, "Community not found.");
    return work(db);
  }, { maxWait: 5_000, timeout: 15_000 });
}
