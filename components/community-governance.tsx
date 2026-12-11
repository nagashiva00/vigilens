import {
  leaveCommunityAction, removeMemberAction, setRoleAction, proposeDissolveAction, editCommunityAction,
} from "@/app/(app)/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { dissolveQuorum } from "@/lib/services/poll-rules";
import type { getCommunityInfo } from "@/lib/services/communities";

type CommunityInfo = Awaited<ReturnType<typeof getCommunityInfo>>;
type Member = CommunityInfo["members"][number];

function SuccessorPicker({ successors }: { successors: Member[] }) {
  return (
    <label className="form-field">
      New administrator
      <select name="successorId" required defaultValue="">
        <option value="" disabled>Choose a member</option>
        {successors.map(({ userId, user }) => <option key={userId} value={userId}>{user.name}</option>)}
      </select>
    </label>
  );
}

export function CommunityMemberControls({ communityId, info, viewerId }: {
  communityId: string;
  info: CommunityInfo;
  viewerId: string;
}) {
  const soleAdmin = info.admin && info.members.filter((member) => member.role === "ADMIN").length === 1;
  const successors = info.members.filter((member) => member.role === "MEMBER");
  const needsSuccessor = soleAdmin && info.members.length > 1;

  return (
    <>
      <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-semibold">Members</h2>
        <ul className="mt-3 divide-y divide-[var(--border)]">
          {info.members.map(({ id, role, userId, user }) => {
            const self = userId === viewerId;
            const promotion = role === "MEMBER";
            const canChangeRole = info.admin && (!self || !soleAdmin || needsSuccessor);
            return (
              <li key={id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-medium">{user.name}{self && <span className="ml-2 font-normal text-[var(--muted)]">(you)</span>}</span>
                  <span className="text-[var(--muted)]">{role === "ADMIN" ? "Admin" : "Member"}</span>
                </div>
                {canChangeRole && (
                  <details className="mt-2">
                    <summary className="cursor-pointer font-medium">Manage membership</summary>
                    <div className="mt-3 grid max-w-md gap-4">
                      <ActionForm action={setRoleAction.bind(null, communityId, userId, promotion ? "ADMIN" : "MEMBER")}>
                        {self && needsSuccessor && <SuccessorPicker successors={successors} />}
                        <div>
                          <SubmitButton secondary>
                            {promotion ? "Promote to admin" : self && needsSuccessor ? "Promote successor and step down" : "Change role to member"}
                          </SubmitButton>
                        </div>
                      </ActionForm>
                      {!self && (
                        <ActionForm action={removeMemberAction.bind(null, communityId, userId)}>
                          <label className="form-field">Reason for removal<textarea name="reason" rows={2} maxLength={500} required /></label>
                          <div><SubmitButton secondary>Remove member</SubmitButton></div>
                        </ActionForm>
                      )}
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <details>
          <summary className="cursor-pointer font-semibold text-[var(--error)]">Leave community</summary>
          <div className="mt-4 max-w-md">
            <ActionForm action={leaveCommunityAction.bind(null, communityId)}>
              {needsSuccessor && <SuccessorPicker successors={successors} />}
              <div><SubmitButton secondary>{needsSuccessor ? "Promote & leave" : "Leave community"}</SubmitButton></div>
            </ActionForm>
          </div>
        </details>
      </section>
    </>
  );
}

export function CommunityAdminSettings({ communityId, info }: { communityId: string; info: CommunityInfo }) {
  const { name, description, typeTag } = info.community;
  const memberCount = info.members.length;
  return (
    <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="font-semibold">Community details</h2>
      <div className="mt-4">
        <ActionForm action={editCommunityAction.bind(null, communityId)}>
          <label className="form-field">Name<input name="name" required maxLength={100} defaultValue={name} /></label>
          <label className="form-field">Description<textarea name="description" rows={3} maxLength={1000} defaultValue={description ?? ""} /></label>
          <label className="form-field">Type<input name="typeTag" maxLength={40} defaultValue={typeTag ?? ""} /></label>
          <div><SubmitButton>Save details</SubmitButton></div>
        </ActionForm>
      </div>
      {memberCount > 1 && (
        <details className="mt-6 border-t border-[var(--border)] pt-4">
          <summary className="cursor-pointer font-semibold text-[var(--error)]">Propose dissolve community</summary>
          <p className="mt-3 text-sm text-[var(--muted)]">
            The poll lasts seven days. If proposed now, {memberCount} members can vote and {dissolveQuorum(memberCount)} ballots are required.
            A strict Yes majority archives the community once voting closes.
          </p>
          <div className="mt-4">
            <ActionForm action={proposeDissolveAction.bind(null, communityId)}>
              <div><SubmitButton secondary>Open seven-day poll</SubmitButton></div>
            </ActionForm>
          </div>
        </details>
      )}
    </section>
  );
}
