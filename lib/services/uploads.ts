import "server-only";
import { randomUUID } from "node:crypto";
import type { MediaType, Prisma, UploadPurpose } from "@/generated/prisma/client";
import { cloudinaryClient, FORMATS, uploadSignature } from "@/lib/cloudinary";
import { MAX_ISSUE_PHOTOS, MAX_ISSUE_VIDEOS, MAX_PHOTO_BYTES, MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS } from "@/lib/constants";
import { ActionError } from "@/lib/errors";
import { isActiveIssue, isClosedIssue } from "@/lib/issue-rules";
import { getPrisma } from "@/lib/prisma";
import { inCommunityTransaction, requireOwner, requireRole } from "@/lib/services/access";
import { assertOriginalIssue, requireIssueAccess, requireIssueAdmin } from "@/lib/services/issue-access";

type Intent = {
  ownerId: string;
  communityId: string | null;
  issueId: string | null;
  draftKey: string;
  type: MediaType;
  purpose: UploadPurpose;
};

const lifetime = 15 * 60_000;

async function authorizeIntent(db: Prisma.TransactionClient, intent: Intent) {
  const { ownerId, issueId, communityId, type, purpose } = intent;
  if (purpose === "AVATAR") {
    if (type !== "PHOTO" || issueId || communityId) throw new ActionError(400, "An avatar must be a profile photo.");
    return;
  }
  if (!communityId) throw new ActionError(400, "Select a community.");
  await requireRole(db, ownerId, communityId, purpose === "COMMUNITY" ? "ADMIN" : "MEMBER");
  const community = await db.community.findUniqueOrThrow({ where: { id: communityId } });
  if (community.isArchived) throw new ActionError(409, "This community is archived.");
  if (purpose === "COMMUNITY") {
    if (type !== "PHOTO" || issueId) throw new ActionError(400, "A community photo must be an image.");
    return;
  }
  if (purpose === "ISSUE" && !issueId) return;
  const issue = issueId ? await db.issue.findFirst({ where: { id: issueId, communityId } }) : null;
  if (!issue) throw new ActionError(404, "Issue not found.");
  const access = await requireIssueAccess(db, ownerId, issue, true);
  assertOriginalIssue(issue);
  if (issue.isHidden) throw new ActionError(409, "This issue is unavailable for attachments.");
  if (purpose === "PROOF") {
    requireIssueAdmin(access);
    if (type !== "PHOTO" || !isActiveIssue(issue.status) || issue.status === "OPEN") {
      throw new ActionError(409, "This issue is unavailable for resolution proof.");
    }
  } else {
    requireOwner(ownerId, issue.reporterId);
    const editable = purpose === "ISSUE" ? issue.status === "OPEN" : issue.status !== "OPEN" && !isClosedIssue(issue.status);
    if (!editable) throw new ActionError(409, "This issue is unavailable for attachment changes.");
  }
}

export async function startUpload(intent: Intent, declaredBytes: number) {
  const maxBytes = intent.type === "PHOTO" ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES;
  if (declaredBytes <= 0 || declaredBytes > maxBytes) throw new ActionError(400, "The selected file exceeds its size limit.");
  const newIntent = async (db: Prisma.TransactionClient) => {
    await authorizeIntent(db, intent);
    const now = new Date();
    const [recent, inDraft] = await Promise.all([
      db.mediaUpload.count({ where: { ownerId: intent.ownerId, createdAt: { gt: new Date(now.getTime() - 60 * 60_000) } } }),
      db.mediaUpload.count({
        where: {
          ownerId: intent.ownerId, draftKey: intent.draftKey,
          type: intent.type, purpose: intent.purpose, expiresAt: { gt: now },
        },
      }),
    ]);
    const maxInDraft = intent.purpose === "AVATAR" || intent.purpose === "COMMUNITY" ? 1
      : intent.type === "PHOTO" ? MAX_ISSUE_PHOTOS : MAX_ISSUE_VIDEOS;
    if (recent >= 36 || inDraft >= maxInDraft + 2) {
      throw new ActionError(409, "You have reached the upload limit. Reuse an existing attachment or try again later.");
    }
    const publicId = `vigilens/${process.env.VERCEL_ENV || "development"}/${randomUUID()}`;
    const upload = await db.mediaUpload.create({
      data: { ...intent, publicId, expiresAt: new Date(now.getTime() + lifetime) },
      select: { id: true },
    });
    return { id: upload.id, ...uploadSignature(publicId, intent.type) };
  };
  if (intent.communityId) return inCommunityTransaction(intent.communityId, newIntent);
  return getPrisma().$transaction(async (db) => {
    await db.$queryRaw`SELECT id FROM "user" WHERE id = ${intent.ownerId} FOR UPDATE`;
    return newIntent(db);
  }, { timeout: 15_000 });
}

function providerHttpCode(error: unknown) {
  return typeof error === "object" && error && "http_code" in error ? error.http_code : undefined;
}

export async function verifyUpload(ownerId: string, uploadId: string) {
  const db = getPrisma();
  const upload = await db.mediaUpload.findFirst({ where: { id: uploadId, ownerId } });
  if (!upload) throw new ActionError(404, "Upload not found.");
  if (upload.expiresAt <= new Date() || upload.attachedAt) throw new ActionError(409, "This upload has expired or was already attached.");
  await authorizeIntent(db, upload);
  if (upload.verifiedAt) return true;
  const { cloudinary } = cloudinaryClient();
  const resource_type = upload.type === "PHOTO" ? "image" : "video";
  let asset: { type: string; public_id: string; asset_id: string; resource_type: string; bytes: number; duration?: number; format: string };
  try {
    asset = await cloudinary.api.resource(upload.publicId, { type: "authenticated", resource_type, media_metadata: true });
  } catch (error) {
    if (providerHttpCode(error) === 404) return false;
    throw new Error("The media provider could not verify the upload.");
  }
  const maxBytes = upload.type === "PHOTO" ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES;
  if (asset.type !== "authenticated" || asset.public_id !== upload.publicId || asset.resource_type !== resource_type ||
      !asset.asset_id || !Number.isInteger(asset.bytes) || asset.bytes < 1 || asset.bytes > maxBytes ||
      !FORMATS[upload.type].includes(asset.format) ||
      (upload.type === "VIDEO" && (!asset.duration || asset.duration < 0 || asset.duration > MAX_VIDEO_SECONDS))) {
    await db.mediaUpload.updateMany({ where: { id: uploadId, attachedAt: null }, data: { expiresAt: new Date() } });
    throw new ActionError(400, "The file doesn’t meet the required format, size, or duration.");
  }
  const updated = await db.mediaUpload.updateMany({
    where: { id: uploadId, ownerId, attachedAt: null, expiresAt: { gt: new Date() } },
    data: { providerId: asset.asset_id, format: asset.format, bytes: asset.bytes, duration: asset.duration, verifiedAt: new Date() },
  });
  if (!updated.count) throw new ActionError(409, "This upload expired before it was verified.");
  return true;
}

export async function expiredUploadCandidates(now: Date, take: number) {
  return getPrisma().mediaUpload.findMany({
    where: { attachedAt: null, expiresAt: { lte: new Date(now.getTime() - 60 * 60_000) } },
    orderBy: [{ expiresAt: "asc" }, { id: "asc" }], take,
    select: { id: true },
  });
}

export async function cleanExpiredUpload(id: string) {
  const db = getPrisma();
  const upload = await db.mediaUpload.findFirst({
    where: { id, attachedAt: null, expiresAt: { lte: new Date(Date.now() - 60 * 60_000) } },
  });
  if (!upload) return false;
  const { cloudinary } = cloudinaryClient();
  await cloudinary.uploader.destroy(upload.publicId, {
    type: "authenticated", resource_type: upload.type === "PHOTO" ? "image" : "video", invalidate: true,
  });
  const result = await db.mediaUpload.deleteMany({ where: { id, attachedAt: null } });
  return Boolean(result.count);
}
