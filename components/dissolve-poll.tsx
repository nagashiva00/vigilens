import { ActionForm, SubmitButton } from "@/components/action-form";
import { voteOnDissolveAction } from "@/app/(app)/actions";
import type { getActivePoll } from "@/lib/services/governance";

export function DissolvePoll({ communityId, poll }: { communityId: string; poll: NonNullable<Awaited<ReturnType<typeof getActivePoll>>> }) {
  const finished = poll.endsAt <= new Date();
  const deadline = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(poll.endsAt);
  return (
    <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="font-semibold">Dissolve community poll</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">
        {finished ? "Voting has ended. The result is pending." : <>Voting ends <time dateTime={poll.endsAt.toISOString()}>{deadline} UTC</time>.</>}
        {" "}A Yes majority and at least {poll.requiredVotes} of {poll.eligibleCount} ballots are required.
      </p>
      {poll.vote && <p className="mt-2 text-sm">Your vote is <strong>{poll.vote === "YES" ? "Yes" : "No"}</strong>.</p>}
      {poll.eligible && !finished && (
        <div className="mt-3">
          <ActionForm action={voteOnDissolveAction.bind(null, communityId, poll.id)}>
            <div className="flex gap-2">
              <SubmitButton name="vote" value="YES">Vote Yes</SubmitButton>
              <SubmitButton name="vote" value="NO" secondary>Vote No</SubmitButton>
            </div>
          </ActionForm>
        </div>
      )}
      {!poll.eligible && <p className="mt-2 text-sm">Voting is limited to members who were present when the poll opened.</p>}
    </section>
  );
}
