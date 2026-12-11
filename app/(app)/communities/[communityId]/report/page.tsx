import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { IssueComposer } from "@/components/issue-composer";
import { ActionError } from "@/lib/errors";
import { requireUser } from "@/lib/session";
import { getCommunityView } from "@/lib/services/communities";

export const metadata = { title: "Report an issue" };

export default async function ReportIssue({ params, searchParams }: PageProps<"/communities/[communityId]/report">) {
  const [{ communityId }, { draft }, user] = await Promise.all([params, searchParams, requireUser()]);
  const view = await getCommunityView(user.id, communityId).catch((error: unknown) => {
    if (error instanceof ActionError && error.status === 404) notFound();
    throw error;
  });
  if (view.kind !== "community" || !view.membership) notFound();
  return <IssueComposer actorId={user.id} communityId={communityId} communityName={view.community.name} initialKey={randomUUID()} retryDraft={draft === "1"} />;
}
