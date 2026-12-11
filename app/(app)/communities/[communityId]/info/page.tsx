import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { CommunityAdminSettings, CommunityMemberControls } from "@/components/community-governance";
import { CommunityPhotoForm } from "@/components/community-photo-form";
import { Disclosure } from "@/components/disclosure";
import { ModerationPanel } from "@/components/moderation-panel";
import { RouteTabs } from "@/components/route-tabs";
import { ActionError } from "@/lib/errors";
import { getCommunityInfo } from "@/lib/services/communities";
import { moderationQueue } from "@/lib/services/moderation";
import { requireUser } from "@/lib/session";
import { reviewJoinAction, updateInviteAction } from "../../../actions";

export default async function CommunityInfoPage({ params, searchParams }: PageProps<"/communities/[communityId]/info">) {
  const [{ communityId }, user, { tab }] = await Promise.all([params, requireUser(), searchParams]);
  const info = await getCommunityInfo(user.id, communityId).catch((error: unknown) => {
    if (error instanceof ActionError && error.status === 404) notFound();
    throw error;
  });
  const selected = tab === "members" || tab === "reports" ? tab : "general";
  const controls = <CommunityMemberControls communityId={communityId} info={info} viewerId={user.id} />;
  const queue = info.admin && selected === "reports" ? await moderationQueue(user.id, communityId) : null;
  const general = <>
      <CommunityAdminSettings communityId={communityId} info={info} />
      <CommunityPhotoForm communityId={communityId} photoId={info.community.photoId} draftKey={randomUUID()} />
      {info.admin && info.community.joinMode === "INVITE" && (
        <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="font-semibold">Invite code</h2>
          {info.inviteCode && <code className="mt-2 block break-all text-sm">{info.inviteCode}</code>}
          <div className="mt-4">
            <ActionForm action={updateInviteAction.bind(null, communityId, !info.inviteCode)}>
              <div><SubmitButton secondary={Boolean(info.inviteCode)}>{info.inviteCode ? "Revoke invite code" : "Generate invite code"}</SubmitButton></div>
            </ActionForm>
          </div>
        </section>
      )}
  </>;
  const members = <>
      {info.community.joinMode === "APPROVAL" && (
        <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="font-semibold">Pending requests</h2>
          {info.requests.length ? (
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {info.requests.map(({ id, note, user }) => (
                <li key={id} className="py-3">
                  <Disclosure label={user.name}>
                    <p className="mt-2 text-sm whitespace-pre-wrap text-[var(--muted)]">{note || "No note provided"}</p>
                    <div className="mt-3">
                      <ActionForm action={reviewJoinAction.bind(null, id)}>
                        <div className="flex flex-wrap gap-2">
                          <SubmitButton name="decision" value="approve">Approve</SubmitButton>
                          <SubmitButton name="decision" value="reject" secondary>Reject</SubmitButton>
                        </div>
                      </ActionForm>
                    </div>
                  </Disclosure>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-[var(--muted)]">No pending requests.</p>}
        </section>
      )}
      {controls}
  </>;
  const path = `/communities/${communityId}`;
  return (
    <div className="max-w-3xl">
      <Link className="text-link text-sm" href={path}>Back to community</Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">{info.community.name}</h1>
      {info.community.description && <p className="mt-3 whitespace-pre-wrap">{info.community.description}</p>}
      {info.admin ? <div className="mt-6">
        <RouteTabs id="admin" label="Admin panel" selected={selected} tabs={[
          { id: "general", label: "General", href: `${path}/info?tab=general` },
          { id: "members", label: "Members", href: `${path}/info?tab=members` },
          { id: "reports", label: "Reports", href: `${path}/info?tab=reports` },
        ]}>
          {selected === "general" && general}
          {selected === "members" && members}
          {queue && <ModerationPanel communityId={communityId} queue={queue} />}
        </RouteTabs>
      </div> : controls}
    </div>
  );
}
