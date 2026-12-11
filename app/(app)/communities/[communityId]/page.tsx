import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { DissolvePoll } from "@/components/dissolve-poll";
import { CommunityIssueFeed } from "@/components/community-issue-feed";
import { CommunityVisit } from "@/components/community-visit";
import { ActionError } from "@/lib/errors";
import { getCommunityView } from "@/lib/services/communities";
import { getActivePoll } from "@/lib/services/governance";
import { requireUser } from "@/lib/session";
import { cancelJoinAction, joinInviteAction, joinOpenAction, requestJoinAction } from "../../actions";

export default async function CommunityPage({ params, searchParams }: PageProps<"/communities/[communityId]">) {
  const [{ communityId }, user, query] = await Promise.all([params, requireUser(), searchParams]);
  const view = await getCommunityView(user.id, communityId).catch((error: unknown) => {
    if (error instanceof ActionError && error.status === 404) notFound();
    throw error;
  });

  if (view.kind === "invite") {
    return (
      <div className="max-w-xl">
        <Link className="text-link text-sm" href="/explore">Back to Explore</Link>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">Invite required</h1>
        <div className="mt-6 max-w-sm">
          <ActionForm action={joinInviteAction}>
            <label className="form-field">Invite code<input name="code" required maxLength={24} autoComplete="off" /></label>
            <SubmitButton>Join community</SubmitButton>
          </ActionForm>
        </div>
      </div>
    );
  }

  if (view.kind === "archived") {
    return (
      <div className="max-w-3xl">
        <Link className="text-link text-sm" href="/communities">Back to Communities</Link>
        <header className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
          {view.community.photoId && <Image src={`/api/media/${view.community.photoId}`} width={1200} height={400} unoptimized alt={`${view.community.name} community`} className="mb-5 h-44 w-full rounded-xl object-cover sm:h-56" />}
          <h1 className="break-words text-3xl font-bold tracking-tight">{view.community.name}</h1>
          <p className="mt-2 text-sm font-semibold">Archived community</p>
          {view.community.description && <p className="mt-4 whitespace-pre-wrap">{view.community.description}</p>}
        </header>
        <CommunityIssueFeed userId={user.id} communityId={communityId} query={query} archived />
      </div>
    );
  }

  const { community, membership, pending } = view;
  const poll = membership ? await getActivePoll(user.id, communityId) : null;
  return (
    <div className="max-w-3xl">
      <Link className="text-link text-sm" href={membership ? "/communities" : "/explore"}>Back to {membership ? "Communities" : "Explore"}</Link>
      <header className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
        {community.photoId && <Image src={`/api/media/${community.photoId}`} width={1200} height={400} unoptimized alt={`${community.name} community`} className="mb-5 h-44 w-full rounded-xl object-cover sm:h-56" />}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-bold tracking-tight">{community.name}</h1>
            <p className="mt-2 text-sm text-[var(--muted)]">{community.typeTag ? `${community.typeTag} · ` : ""}{community._count.memberships} members</p>
          </div>
          {membership && <Link className="button button-secondary" href={`/communities/${communityId}/info`}>{membership.role === "ADMIN" ? "Admin panel" : "Community info"}</Link>}
        </div>
        {community.description && <p className="mt-4 break-words whitespace-pre-wrap">{community.description}</p>}
      </header>
      {poll && <DissolvePoll communityId={communityId} poll={poll} />}
      {membership && <>
        <CommunityVisit communityId={communityId} />
        <CommunityIssueFeed userId={user.id} communityId={communityId} query={query} />
      </>}
      {!membership && (
        <div className="mt-6 max-w-md">
          {community.joinMode === "OPEN" ? (
            <ActionForm action={joinOpenAction.bind(null, communityId)}><div><SubmitButton>Join community</SubmitButton></div></ActionForm>
          ) : pending ? (
            <ActionForm action={cancelJoinAction.bind(null, communityId)}>
              <p role="status">Your request is pending review.</p>
              <div><SubmitButton secondary>Cancel request</SubmitButton></div>
            </ActionForm>
          ) : (
            <details>
              <summary className="button">Request to join</summary>
              <div className="mt-4">
                <ActionForm action={requestJoinAction.bind(null, communityId)}>
                  <label className="form-field">Note <span className="font-normal text-[var(--muted)]">Optional, visible only to reviewing administrators</span><textarea name="note" rows={3} maxLength={500} /></label>
                  <div><SubmitButton>Send request</SubmitButton></div>
                </ActionForm>
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
