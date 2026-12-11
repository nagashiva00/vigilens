import "server-only";
import { ActionError } from "@/lib/errors";
import { getPrisma } from "@/lib/prisma";
import { requireIssueAccess } from "@/lib/services/issue-access";

const issueScope = { communityId: true, reporterId: true, isHidden: true, deletedAt: true } as const;

export async function getMediaForViewer(actorId: string, uploadId: string) {
  const db = getPrisma();
  const asset = await db.mediaUpload.findFirst({
    where: { id: uploadId, attachedAt: { not: null } },
    select: {
      publicId: true, type: true, format: true, purpose: true, ownerId: true, communityId: true,
      issueMedia: { select: { issue: { select: issueScope } } },
      attemptMedia: { select: { attempt: { select: { issue: { select: issueScope } } } } },
    },
  });
  if (!asset?.format) throw new ActionError(404, "Attachment not found.");
  const issue = asset.issueMedia?.issue ?? asset.attemptMedia?.attempt.issue;
  if (issue) {
    await requireIssueAccess(db, actorId, issue);
  } else if (asset.purpose === "COMMUNITY" && asset.communityId) {
    const community = await db.community.findFirst({
      where: { id: asset.communityId, photoId: uploadId },
      select: { isArchived: true, joinMode: true, memberships: { where: { userId: actorId }, select: { id: true } }, archiveReaders: { where: { userId: actorId }, select: { userId: true } } },
    });
    if (!community || (community.isArchived ? !community.archiveReaders.length : community.joinMode === "INVITE" && !community.memberships.length)) {
      throw new ActionError(404, "Community photo not found.");
    }
  } else if (asset.purpose === "AVATAR") {
    const owner = await db.user.findFirst({
      where: { id: asset.ownerId, image: `/api/media/${uploadId}` },
      select: { id: true },
    });
    if (!owner) throw new ActionError(404, "Profile photo not found.");
    if (owner.id !== actorId) {
      const shared = await db.communityMembership.findFirst({
        where: { userId: actorId, community: { memberships: { some: { userId: owner.id } } } },
        select: { id: true },
      });
      if (!shared) throw new ActionError(404, "Profile photo not found.");
    }
  } else {
    throw new ActionError(404, "Attachment not found.");
  }
  return { publicId: asset.publicId, type: asset.type, format: asset.format };
}
