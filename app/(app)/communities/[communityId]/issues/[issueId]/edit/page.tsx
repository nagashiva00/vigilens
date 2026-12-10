import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { IssueComposer } from "@/components/issue-composer";
import { ActionError } from "@/lib/errors";
import { requireUser } from "@/lib/session";
import { issueDetailsFor } from "@/lib/services/issue-queries";

export const metadata = { title: "Edit issue" };

export default async function EditIssue({ params }: PageProps<"/communities/[communityId]/issues/[issueId]/edit">) {
  const [{ communityId, issueId }, user] = await Promise.all([params, requireUser()]);
  const issue = await issueDetailsFor(user.id, communityId, issueId).catch((error: unknown) => {
    if (error instanceof ActionError && error.status === 404) notFound();
    throw error;
  });
  if (issue.reporterId !== user.id || issue.archived || issue.isMerged || issue.isHidden || issue.status !== "OPEN") notFound();
  return <IssueComposer actorId={user.id} communityId={communityId} communityName={issue.community.name} initialKey={randomUUID()} edit={{
    id: issue.id, revision: issue.updatedAt.toISOString(), description: issue.description, location: issue.locationText,
    position: issue.locationLat !== null && issue.locationLng !== null ? { lat: issue.locationLat, lng: issue.locationLng } : null,
    media: issue.media.map(({ uploadId, upload }, index) => ({ id: uploadId, type: upload.type, name: `${upload.type === "PHOTO" ? "Photo" : "Video"} ${index + 1}` })),
  }} />;
}
