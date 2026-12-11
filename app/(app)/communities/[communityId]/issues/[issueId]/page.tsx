import { randomUUID } from "node:crypto";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Disclosure } from "@/components/disclosure";
import { DelayBadge } from "@/components/issue-card";
import { IssueEngagement } from "@/components/issue-engagement";
import { IssueWorkForm } from "@/components/issue-work-form";
import { LocationPreview } from "@/components/location-preview";
import { FEEDBACK_WINDOW_MS } from "@/lib/constants";
import { ActionError } from "@/lib/errors";
import { isActiveIssue, isClosedIssue, issueTitle, SATISFACTION_LABELS, sectionForStatus, STATUS_LABELS } from "@/lib/issue-rules";
import { requireUser } from "@/lib/session";
import { issueDetailsFor, issueFeed } from "@/lib/services/issue-queries";
import {
  addCommentAction, appendUpdateAction, changeIssueStatusAction, deleteCommentAction, deleteIssueAction,
  editCommentAction, flagResolutionAction, rateResolutionAction, reportIssueAction, reviseEstimateAction, suggestDuplicateAction,
} from "@/app/(app)/issue-actions";

const satisfaction = ["POOR", "FAIR", "GOOD", "GREAT", "EXCELLENT"];

function formattedDate(date: Date) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(date) + " UTC";
}

function Gallery({ photos, title }: { photos: { uploadId: string }[]; title: string }) {
  if (!photos.length) return null;
  return <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
    {photos.map(({ uploadId }, index) => <a href={`/api/media/${uploadId}`} key={uploadId} target="_blank" rel="noreferrer" aria-label={`Open ${title.toLowerCase()} photo ${index + 1}`}>
      <Image width={480} height={270} unoptimized src={`/api/media/${uploadId}?size=thumbnail`} className="aspect-video w-full rounded-lg object-cover" alt={`${title} photo ${index + 1}`} />
    </a>)}
  </div>;
}

type Detail = Awaited<ReturnType<typeof issueDetailsFor>>;

function Resolution({ issue, userId, writable }: { issue: Detail; userId: string; writable: boolean }) {
  const [attempt, ...earlier] = issue.attempts;
  if (!attempt) return null;
  const endsAt = new Date(attempt.resolvedAt.getTime() + FEEDBACK_WINDOW_MS);
  const open = writable && issue.status === "RESOLVED" && endsAt > issue.evaluatedAt;
  const own = attempt.ratings[0];
  const flagged = attempt.flags.some((flag) => flag.userId === userId);
  return (
    <section id="resolution" className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="text-lg font-semibold">{attempt.attemptNumber > 1 ? `Resolution attempt ${attempt.attemptNumber}` : "Resolution"}</h2>
      {earlier.length > 0 && <Disclosure label={`${earlier.length} earlier ${earlier.length === 1 ? "attempt" : "attempts"}`}>
        {earlier.map((item) => <article key={item.id} className="mt-3 rounded-lg border border-[var(--border)] p-4">
          <p className="text-sm font-semibold">Attempt {item.attemptNumber}</p>
          <p className="mt-2 whitespace-pre-wrap">{item.resolutionNote}</p>
          <p className="mt-2 text-sm text-[var(--muted)]">{item.reopenReason === "FLAGGED_NOT_FIXED" ? "Reopened after members flagged the fix." : item.reopenReason === "LOW_SATISFACTION" ? "Reopened after low satisfaction ratings." : ""}</p>
          <Gallery photos={item.media} title="Earlier proof" />
        </article>)}
      </Disclosure>}
      <div>
        <p className="whitespace-pre-wrap">{attempt.resolutionNote}</p>
        <Gallery photos={attempt.media} title="Resolution proof" />
      </div>
      <p className="text-sm text-[var(--muted)]">{attempt._count.ratings} ratings · {attempt._count.flags} not-fixed flags</p>
      {issue.admin && attempt.flags.length > 0 && <details>
        <summary className="cursor-pointer font-medium">Flag reasons</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{attempt.flags.map((flag) => <li key={flag.userId}>{flag.reason}</li>)}</ul>
      </details>}
      {open && <>
        <p className="text-sm text-[var(--muted)]">Feedback closes <time dateTime={endsAt.toISOString()}>{formattedDate(endsAt)}</time>.</p>
        <ActionForm action={rateResolutionAction.bind(null, attempt.id)}>
          <fieldset><legend className="mb-2 text-sm font-semibold">How well was this fixed?</legend>
            <div className="flex flex-wrap gap-2">{satisfaction.map((level, index) => (
              <label key={level} className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-sm">
                <input type="radio" value={level} name="satisfaction" required defaultChecked={own?.level === level} />{SATISFACTION_LABELS[index]}
              </label>
            ))}</div>
          </fieldset>
          <label className="form-field">Comment <span className="font-normal text-[var(--muted)]">Optional</span><textarea name="comment" maxLength={1200} rows={2} defaultValue={own?.comment ?? ""} /></label>
          <div><SubmitButton>{own ? "Update satisfaction rating" : "Save satisfaction rating"}</SubmitButton></div>
        </ActionForm>
        {flagged ? <p className="text-sm">You flagged this resolution.</p> : <details>
          <summary className="cursor-pointer font-semibold text-[var(--error)]">Not actually fixed</summary>
          <div className="mt-3"><ActionForm action={flagResolutionAction.bind(null, attempt.id)}>
            <label className="form-field">Reason<textarea name="reason" required rows={2} maxLength={1200} /></label>
            <div><SubmitButton secondary>Flag resolution</SubmitButton></div>
          </ActionForm></div>
        </details>}
      </>}
      {!open && issue.status === "RESOLVED" && <p className="text-sm text-[var(--muted)]">Feedback ended.</p>}
    </section>
  );
}

export default async function IssueDetail({ params, searchParams }: PageProps<"/communities/[communityId]/issues/[issueId]">) {
  const [{ communityId, issueId }, user, query] = await Promise.all([params, requireUser(), searchParams]);
  const issue = await issueDetailsFor(user.id, communityId, issueId).catch((error: unknown) => {
    if (error instanceof ActionError && error.status === 404) notFound();
    throw error;
  });
  const title = issueTitle(issue.description);
  const community = `/communities/${communityId}`;
  const href = `${community}/issues/${issueId}`;
  const back = query.from === "home-open" ? "/?tab=open" : query.from === "home-updates" ? "/?tab=updates"
    : `${community}?tab=${query.from === "delayed" ? "delayed" : sectionForStatus(issue.status)}`;
  const draft = query.draft === "1" ? { actorId: user.id, communityId } : undefined;
  const author = issue.reporterId === user.id;
  const writable = !issue.archived && !issue.isMerged && !issue.isHidden && !isClosedIssue(issue.status);
  const admin = writable && issue.admin && isActiveIssue(issue.status);
  const related = writable && issue.status === "OPEN"
    ? (await issueFeed(user.id, { communityId, section: "active" }, "recent")).cards.filter((candidate) => candidate.id !== issueId && !candidate.isHidden)
    : [];
  const statusAction = changeIssueStatusAction.bind(null, issue.id, issue.status);
  const photos = issue.media.filter((item) => item.upload.type === "PHOTO");
  const videos = issue.media.filter((item) => item.upload.type === "VIDEO");
  return (
    <div className="grid max-w-3xl gap-5">
      <div className="flex items-center justify-between gap-4">
        <Link className="text-link text-sm" href={back}>Back</Link>
        {!issue.archived && !issue.isMerged && <details className="relative">
          <summary className="cursor-pointer text-sm font-semibold">Issue options</summary>
          <div className="absolute right-0 z-10 mt-2 grid w-64 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow">
            {author && issue.status === "OPEN" && <>
              {!issue.isHidden && <Link className="text-link text-sm" href={`${href}/edit`}>Edit issue</Link>}
              <details><summary className="cursor-pointer text-sm text-[var(--error)]">Delete issue</summary>
                <ActionForm action={deleteIssueAction.bind(null, issueId, issue.updatedAt.toISOString())}><SubmitButton secondary>Confirm delete</SubmitButton></ActionForm>
              </details>
            </>}
            {author && writable && issue.status !== "OPEN" && <Link className="text-link text-sm" href={`${href}#add-update`}>Add update</Link>}
            {!issue.isHidden && issue.status !== "NOT_ACTIONABLE" && <ActionForm action={reportIssueAction.bind(null, issueId)}>
              <label className="form-field">Report this issue<select name="reason" required defaultValue="">
                <option value="" disabled>Choose a reason</option><option value="SPAM">Spam</option>
                <option value="OFFENSIVE_MALICIOUS">Offensive or malicious</option><option value="IRRELEVANT">Irrelevant</option>
                <option value="UNVERIFIABLE">Unverifiable or insufficient</option>
              </select></label>
              <SubmitButton secondary>Report issue</SubmitButton>
            </ActionForm>}
          </div>
        </details>}
      </div>
      {draft && <p className="rounded-lg bg-[#274539] p-3 text-sm">Not what you meant? <Link className="text-link" href={`${community}/report?draft=1`}>Go back to your draft</Link>.</p>}
      {issue.isMerged && <p className="rounded-lg bg-[#274539] p-3 text-sm">This report was merged. {issue.mergedInto && <Link className="text-link" href={`${community}/issues/${issue.mergedInto.id}`}>Open the current issue</Link>}</p>}
      <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link href={`${community}?tab=${sectionForStatus(issue.status)}`} className="text-link">{issue.community.name}</Link>
          <span className="rounded-full bg-[var(--canvas)] px-2.5 py-1 text-xs font-semibold">{STATUS_LABELS[issue.status]}{issue.status === "RESOLVED" && (issue.attempts[0]?.attemptNumber ?? 0) > 1 ? ` · Attempt ${issue.attempts[0].attemptNumber}` : ""}</span>
          <DelayBadge delay={issue.delay} />
          {issue.isHidden && <span className="text-xs text-[var(--error)]">Hidden</span>}
        </div>
        <p className="mt-4 text-sm text-[var(--muted)]">{issue.reporter.name} · <time dateTime={issue.createdAt.toISOString()}>{formattedDate(issue.createdAt)}</time></p>
        <h1 className="mt-2 break-words text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-3 flex items-center gap-2 text-sm"><MapPin size={17} aria-hidden="true" />{issue.locationText}</p>
        {issue.locationLat !== null && issue.locationLng !== null && <LocationPreview position={{ lat: issue.locationLat, lng: issue.locationLng }} />}
        <Gallery photos={photos} title="Issue" />
        {videos.map(({ uploadId }) => <video key={uploadId} controls playsInline preload="metadata" aria-label="Issue video"
          poster={`/api/media/${uploadId}?size=thumbnail`} src={`/api/media/${uploadId}`} className="mt-3 aspect-video w-full rounded-xl bg-black" />)}
        <p className="mt-4 break-words whitespace-pre-wrap">{issue.description}</p>
        {issue.notActionableReason && <p className="mt-4 rounded-lg bg-[var(--canvas)] p-3"><strong>Reason</strong><br />{issue.notActionableReason}</p>}
        {issue.updates.length > 0 && <section className="mt-5 border-l-2 border-[var(--border)] pl-4">
          <h2 className="font-semibold">Reporter updates</h2>
          {issue.updates.map((update) => <div key={update.id} className="mt-3">
            <time className="text-xs text-[var(--muted)]" dateTime={update.createdAt.toISOString()}>{formattedDate(update.createdAt)}</time>
            <p className="whitespace-pre-wrap">{update.content}</p>
          </div>)}
        </section>}
        <div className="mt-5"><IssueEngagement issueId={issueId} href={href} stats={issue.stats} hasUpvoted={issue.hasUpvoted} readOnly={!writable} draft={draft} /></div>
      </article>
      {admin && <section className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">Admin actions</h2>
        {issue.status === "OPEN" && <ActionForm action={statusAction}><input type="hidden" name="next" value="ACKNOWLEDGED" /><input type="hidden" name="draftKey" value={randomUUID()} /><div><SubmitButton>Acknowledge</SubmitButton></div></ActionForm>}
        {issue.status === "ACKNOWLEDGED" && <details><summary className="cursor-pointer font-medium">Start work</summary><div className="mt-3"><IssueWorkForm mode="progress" communityId={communityId} issueId={issueId} draftKey={randomUUID()} action={statusAction} priorEstimate={Boolean(issue.inProgressEstimatedAt)} /></div></details>}
        {issue.status === "IN_PROGRESS" && <details><summary className="cursor-pointer font-medium">Update expected resolution date</summary><div className="mt-3"><IssueWorkForm mode="estimate" communityId={communityId} issueId={issueId} draftKey={randomUUID()} action={reviseEstimateAction.bind(null, issueId)} priorEstimate={Boolean(issue.inProgressEstimatedAt)} /></div></details>}
        {issue.status !== "OPEN" && <details><summary className="cursor-pointer font-medium">Resolve issue</summary><div className="mt-3"><IssueWorkForm mode="resolve" communityId={communityId} issueId={issueId} draftKey={randomUUID()} action={statusAction} /></div></details>}
        <details><summary className="cursor-pointer font-medium">Mark not actionable</summary><div className="mt-3"><IssueWorkForm mode="not-actionable" communityId={communityId} issueId={issueId} draftKey={randomUUID()} action={statusAction} /></div></details>
      </section>}
      {issue.attempts.length > 0 && <Resolution issue={issue} userId={user.id} writable={writable} />}
      {author && writable && issue.status !== "OPEN" && <section id="add-update" className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="mb-3 text-lg font-semibold">Add update</h2>
        <IssueWorkForm mode="update" communityId={communityId} issueId={issueId} draftKey={randomUUID()} action={appendUpdateAction.bind(null, issueId)} photoLimit={Math.max(0, 5 - photos.length)} videoLimit={Math.max(0, 1 - videos.length)} />
      </section>}
      {related.length > 0 && <details className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <summary className="cursor-pointer font-semibold">Suggest a duplicate</summary>
        <div className="mt-3"><ActionForm action={suggestDuplicateAction.bind(null, issueId)}>
          <label className="form-field">Related active issue<select name="targetId" required defaultValue=""><option value="" disabled>Choose an issue</option>
            {related.map((candidate) => <option key={candidate.id} value={candidate.id}>{issueTitle(candidate.description)}</option>)}
          </select></label><div><SubmitButton secondary>Send suggestion</SubmitButton></div>
        </ActionForm></div>
      </details>}
      <section id="comments" className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">Comments</h2>
        {!issue.comments.length && <p className="text-sm text-[var(--muted)]">No comments yet.</p>}
        {issue.comments.map((comment) => <article key={comment.id} className="border-b border-[var(--border)] pb-3">
          <p className="text-sm font-semibold">{comment.author.name} <time className="font-normal text-[var(--muted)]" dateTime={comment.createdAt.toISOString()}>{formattedDate(comment.createdAt)}</time></p>
          <p className="mt-1 break-words whitespace-pre-wrap">{comment.content}</p>
          {comment.originIssueId && <p className="mt-1 text-xs text-[var(--muted)]">From a merged report</p>}
          {comment.authorId === user.id && !issue.archived && !issue.isMerged && <details className="mt-2">
            <summary className="cursor-pointer text-sm font-medium">Manage comment</summary>
            <div className="mt-3 grid gap-3">
              <ActionForm action={editCommentAction.bind(null, comment.id)}><label className="form-field">Edit comment<textarea name="content" required maxLength={1800} rows={2} defaultValue={comment.content} /></label><div><SubmitButton secondary>Save comment</SubmitButton></div></ActionForm>
              <ActionForm action={deleteCommentAction.bind(null, comment.id)}><div><SubmitButton secondary>Delete comment</SubmitButton></div></ActionForm>
            </div>
          </details>}
        </article>)}
        {writable && <ActionForm action={addCommentAction.bind(null, issueId)} completedDraft={draft}>
          <label className="form-field">Add a comment<textarea name="content" required maxLength={1800} rows={2} /></label>
          <div><SubmitButton>Post comment</SubmitButton></div>
        </ActionForm>}
      </section>
    </div>
  );
}
