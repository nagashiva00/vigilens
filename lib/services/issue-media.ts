import "server-only";
import type { Prisma, UploadPurpose } from "@/generated/prisma/client";
import { MAX_ISSUE_PHOTOS, MAX_ISSUE_VIDEOS } from "@/lib/constants";
import { ActionError } from "@/lib/errors";

export async function claimUploads(
  db: Prisma.TransactionClient,
  labels: { actorId: string; communityId: string | null; issueId: string | null; draftKey: string; purpose: UploadPurpose },
  ids: string[],
  now: Date,
) {
  if (!ids.length) return [];
  const uploads = await db.mediaUpload.findMany({
    where: {
      id: { in: ids },
      ownerId: labels.actorId,
      communityId: labels.communityId,
      issueId: labels.issueId,
      draftKey: labels.draftKey,
      purpose: labels.purpose,
      verifiedAt: { not: null },
      attachedAt: null,
      expiresAt: { gt: now },
    },
    select: { id: true, type: true },
  });
  if (uploads.length !== ids.length) throw new ActionError(409, "One or more attachments need to be uploaded again.");
  const claims = await db.mediaUpload.updateMany({
    where: { id: { in: ids }, attachedAt: null },
    data: { attachedAt: now },
  });
  if (claims.count !== ids.length) throw new ActionError(409, "An attachment was already claimed.");
  const positions = new Map(ids.map((id, index) => [id, index]));
  return uploads.sort((left, right) => positions.get(left.id)! - positions.get(right.id)!);
}

export function assertMediaLimits(uploads: { type: "PHOTO" | "VIDEO" }[]) {
  const photos = uploads.filter(({ type }) => type === "PHOTO").length;
  if (photos > MAX_ISSUE_PHOTOS || uploads.length - photos > MAX_ISSUE_VIDEOS) {
    throw new ActionError(400, "An issue can have up to five photos and one video in total.");
  }
}
