import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { reviewDuplicateAction, reviewReportAction, unhideIssueAction } from "@/app/(app)/issue-actions";
import { issueTitle } from "@/lib/issue-rules";
import type { moderationQueue } from "@/lib/services/moderation";

const reasons = {
  SPAM: "Spam", OFFENSIVE_MALICIOUS: "Offensive or malicious",
  IRRELEVANT: "Irrelevant", UNVERIFIABLE: "Unverifiable or insufficient",
};

export function ModerationPanel({ communityId, queue }: { communityId: string; queue: Awaited<ReturnType<typeof moderationQueue>> }) {
  const path = (id: string) => `/communities/${communityId}/issues/${id}`;
  return (
    <section className="mt-6 grid gap-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div>
        <h2 className="text-lg font-semibold">Reports</h2>
        {!queue.reports.length && <p className="mt-2 text-sm text-[var(--muted)]">No open reports.</p>}
        {queue.reports.map(({ id, issue, reason }) => <article key={id} className="mt-3 border-t border-[var(--border)] pt-3">
          <Link className="text-link" href={path(issue.id)}>{issueTitle(issue.description)}</Link>
          <p className="mt-1 text-sm text-[var(--muted)]">{reasons[reason]}</p>
          <div className="mt-2"><ActionForm action={reviewReportAction.bind(null, id)}><div className="flex flex-wrap gap-2">
            {!issue.isHidden && issue.status !== "NOT_ACTIONABLE" && <SubmitButton name="decision" value="hide">Hide issue</SubmitButton>}
            <SubmitButton name="decision" value="dismiss" secondary>Dismiss report</SubmitButton>
          </div></ActionForm></div>
        </article>)}
      </div>
      <details>
        <summary className="cursor-pointer font-semibold">Hidden issues</summary>
        {!queue.hidden.length && <p className="mt-2 text-sm text-[var(--muted)]">No hidden issues.</p>}
        {queue.hidden.map((issue) => <div key={issue.id} className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Link className="text-link" href={path(issue.id)}>{issueTitle(issue.description)}</Link>
          <ActionForm action={unhideIssueAction.bind(null, issue.id)}><SubmitButton secondary>Unhide issue</SubmitButton></ActionForm>
        </div>)}
      </details>
      <details>
        <summary className="cursor-pointer font-semibold">Duplicate suggestions</summary>
        {!queue.suggestions.length && <p className="mt-2 text-sm text-[var(--muted)]">No pending suggestions.</p>}
        {queue.suggestions.map(({ id, sourceIssue, targetIssue }) => <article key={id} className="mt-3 border-t border-[var(--border)] pt-3">
          <p className="text-sm">Merge <Link className="text-link" href={path(sourceIssue.id)}>{issueTitle(sourceIssue.description)}</Link> into <Link className="text-link" href={path(targetIssue.id)}>{issueTitle(targetIssue.description)}</Link></p>
          <div className="mt-2"><ActionForm action={reviewDuplicateAction.bind(null, id)}>
            <label className="form-field">Reason for merging<textarea name="reason" maxLength={1200} rows={2} /></label>
            <div className="flex flex-wrap gap-2"><SubmitButton name="decision" value="merge">Confirm merge</SubmitButton><SubmitButton secondary name="decision" value="dismiss">Dismiss suggestion</SubmitButton></div>
          </ActionForm></div>
        </article>)}
      </details>
      <details>
        <summary className="cursor-pointer font-semibold">Audit log</summary>
        {!queue.audit.length && <p className="mt-2 text-sm text-[var(--muted)]">No audit entries.</p>}
        <ul className="mt-2 grid gap-2">
          {queue.audit.map((entry) => <li key={entry.id} className="border-b border-[var(--border)] pb-2 text-sm">
            <p>{entry.action.toLowerCase().replaceAll("_", " ")} · {entry.actor?.name ?? "System"}</p>
            {entry.reason && <p className="mt-1 whitespace-pre-wrap text-[var(--muted)]">{entry.reason}</p>}
            <time className="text-xs text-[var(--muted)]" dateTime={entry.createdAt.toISOString()}>{entry.createdAt.toISOString().slice(0, 10)}</time>
          </li>)}
        </ul>
      </details>
    </section>
  );
}
