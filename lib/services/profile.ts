import "server-only";
import { getPrisma } from "@/lib/prisma";
import { claimUploads } from "@/lib/services/issue-media";

export function updateProfile(userId: string, name: string, photo?: { draftKey: string; id: string } | null) {
  return getPrisma().$transaction(async (db) => {
    await db.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
    const current = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { image: true } });
    const now = new Date();
    if (photo) {
      await claimUploads(db, {
        actorId: userId, communityId: null, issueId: null, draftKey: photo.draftKey, purpose: "AVATAR",
      }, [photo.id], now);
    }
    await db.user.update({ where: { id: userId }, data: { name, image: photo ? `/api/media/${photo.id}` : photo } });
    const oldId = current.image?.match(/^\/api\/media\/([A-Za-z0-9_-]+)$/)?.[1];
    if (photo !== undefined && oldId) {
      await db.mediaUpload.updateMany({
        where: { id: oldId, ownerId: userId, purpose: "AVATAR" }, data: { attachedAt: null, expiresAt: now },
      });
    }
  }, { timeout: 15_000 });
}
