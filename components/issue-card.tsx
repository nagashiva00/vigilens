import Image from "next/image";
import Link from "next/link";
import { Clock3, Play } from "lucide-react";
import { DAY_MS, FEEDBACK_WINDOW_MS } from "@/lib/constants";
import { isClosedIssue, issueTitle, STATUS_LABELS } from "@/lib/issue-rules";
import type { IssueCardData } from "@/lib/services/issue-queries";
import { IssueEngagement } from "./issue-engagement";

export function DelayBadge({ delay }: { delay: IssueCardData["delay"] }) {
  if (!delay) return null;
  const days = Math.floor(delay.milliseconds / DAY_MS);
  const duration = days ? `${days} ${days === 1 ? "day" : "days"}` : "less than a day";
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4b3921] px-2.5 py-1 text-xs font-medium text-[#ffdc9a]"><Clock3 size={13} aria-hidden="true" />{delay.historical ? "Was delayed" : "Delayed"} {duration} · {STATUS_LABELS[delay.status]}</span>;
}

function relativeTime(date: Date, now: Date) {
  const elapsed = Math.max(0, now.getTime() - date.getTime());
  const hours = Math.floor(elapsed / 3_600_000);
  const days = Math.floor(elapsed / DAY_MS);
  if (days) return `${days}d ago`;
  if (hours) return `${hours}h ago`;
  const minutes = Math.floor(elapsed / 60_000);
  return minutes ? `${minutes}m ago` : "Just now";
}

export function IssueCard({ issue, back }: { issue: IssueCardData; back?: string }) {
  const href = `/communities/${issue.communityId}/issues/${issue.id}${back ? `?from=${back}` : ""}`;
  const readOnly = issue.isHidden || issue.community.isArchived || isClosedIssue(issue.status);
  const attempt = issue.attempts[0];
  const thumb = issue.media[0];
  const title = issueTitle(issue.description);
  const feedbackOpen = attempt && attempt.resolvedAt.getTime() + FEEDBACK_WINDOW_MS > issue.evaluatedAt.getTime();
  return (
    <article className={`content-card rounded-2xl border border-[var(--border)] p-5 sm:p-6 ${readOnly ? "bg-[#152127]" : "bg-[var(--surface)]"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto inline-flex items-center gap-2 text-sm font-medium text-[var(--muted)]"><span className="size-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />{issue.community.name}</span>
        {issue.isHidden && <span className="rounded-full bg-[#512d2c] px-2.5 py-1 text-xs font-medium text-[var(--error)]">Hidden</span>}
        <span className="rounded-full bg-[var(--canvas)] px-2.5 py-1 text-xs font-semibold">{STATUS_LABELS[issue.status]}{issue.status === "RESOLVED" && attempt ? ` · Attempt ${attempt.attemptNumber}` : ""}</span>
        <DelayBadge delay={issue.delay} />
      </div>
      <h2 className="mt-4 text-lg font-semibold leading-snug sm:text-xl"><Link className="line-clamp-2 hover:text-[var(--accent)] hover:underline" href={href}>{title}</Link></h2>
      {thumb && (
        <Link href={href} className="relative mt-3 block overflow-hidden rounded-xl">
          <Image unoptimized width={480} height={270} src={`/api/media/${thumb.uploadId}?size=thumbnail`} alt={`Attachment preview for ${title}`} className="aspect-video w-full object-cover" />
          {thumb.upload.type === "VIDEO" && <span className="absolute inset-0 grid place-items-center"><Play className="rounded-full bg-black/65 p-2 text-white" size={42} aria-hidden="true" /></span>}
          {issue._count.media > 1 && <span className="absolute right-2 bottom-2 rounded-full bg-black/75 px-2.5 py-1 text-xs text-white">+{issue._count.media - 1} more</span>}
        </Link>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
        <IssueEngagement issueId={issue.id} href={href} stats={issue.stats} hasUpvoted={issue.hasUpvoted} readOnly={readOnly} />
        <time className="text-xs text-[var(--muted)]" dateTime={issue.createdAt.toISOString()}>{relativeTime(issue.createdAt, issue.evaluatedAt)}</time>
      </div>
      {issue.status === "RESOLVED" && (
        <p className="mt-2 text-sm text-[var(--muted)]">{feedbackOpen && !readOnly ? <Link className="text-link" href={`${href}#resolution`}>See the fix and give feedback</Link> : "Feedback ended"}</p>
      )}
    </article>
  );
}
