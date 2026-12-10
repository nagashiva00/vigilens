import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { CommunityAdminSettings, CommunityMemberControls } from "@/components/community-governance";
import { ModerationPanel } from "@/components/moderation-panel";
import { ActionError } from "@/lib/errors";
import { getCommunityInfo } from "@/lib/services/communities";
import { moderationQueue } from "@/lib/services/moderation";
import { requireUser } from "@/lib/session";
import { reviewJoinAction, updateInviteAction } from "../../../actions";

export default async function CommunityInfoPage({ params }: PageProps<"/communities/[communityId]/info">) {
  const [{ communityId }, user] = await Promise.all([params, requireUser()]);
  const info = await getCommunityInfo(user.id, communityId).catch((error: unknown) => {
    if (error instanceof ActionError && error.status === 404) notFound();
    throw error;
  });
  const queue = info.admin ? await moderationQueue(user.id, communityId) : null;
  return (
    <div className="max-w-3xl">
      <Link className="text-link text-sm" href={`/communities/${communityId}`}>Back to community</Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">{info.community.name}</h1>
      {info.community.description && <p className="mt-3 whitespace-pre-wrap">{info.community.description}</p>}
      {info.admin && <CommunityAdminSettings communityId={communityId} info={info} />}
      {info.admin && info.community.joinMode === "INVITE" && (
        <section className="mt-6 rounded-xl border border-[var(--border)] bg-white p-5">
          <h2 className="font-semibold">Invite code</h2>
          {info.inviteCode && <code className="mt-2 block break-all text-sm">{info.inviteCode}</code>}
          <div className="mt-4">
            <ActionForm action={updateInviteAction.bind(null, communityId, !info.inviteCode)}>
              <div><SubmitButton secondary={Boolean(info.inviteCode)}>{info.inviteCode ? "Revoke invite code" : "Generate invite code"}</SubmitButton></div>
            </ActionForm>
          </div>
        </section>
      )}
      {info.admin && info.community.joinMode === "APPROVAL" && (
        <section className="mt-6 rounded-xl border border-[var(--border)] bg-white p-5">
          <h2 className="font-semibold">Pending requests</h2>
          {info.requests.length ? (
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {info.requests.map(({ id, note, user }) => (
                <li key={id} className="py-3">
                  <details>
                    <summary className="cursor-pointer">{user.name}</summary>
                    <p className="mt-2 text-sm whitespace-pre-wrap text-[var(--muted)]">{note || "No note provided"}</p>
                    <div className="mt-3">
                      <ActionForm action={reviewJoinAction.bind(null, id)}>
                        <div className="flex flex-wrap gap-2">
                          <SubmitButton name="decision" value="approve">Approve</SubmitButton>
                          <SubmitButton name="decision" value="reject" secondary>Reject</SubmitButton>
                        </div>
                      </ActionForm>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-[var(--muted)]">No pending requests.</p>}
        </section>
      )}
      <CommunityMemberControls communityId={communityId} info={info} viewerId={user.id} />
      {queue && <ModerationPanel communityId={communityId} queue={queue} />}
    </div>
  );
}
