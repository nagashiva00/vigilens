"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { ArrowUp, MessageSquare } from "lucide-react";
import { rateSeverityAction, toggleUpvoteAction } from "@/app/(app)/issue-actions";
import { clearIssueDraft } from "@/lib/draft-storage";
import { SEVERITY_LABELS, severityLabel } from "@/lib/issue-rules";
import type { IssueStats } from "@/lib/services/issue-queries";

const levels = ["MINOR", "MODERATE", "MAJOR", "CRITICAL"];

export function IssueEngagement({ issueId, href, stats, hasUpvoted, readOnly, draft }: {
  issueId: string;
  href: string;
  stats: IssueStats;
  hasUpvoted: boolean;
  readOnly: boolean;
  draft?: { actorId: string; communityId: string };
}) {
  const [upvote, updateUpvote] = useOptimistic({ active: hasUpvoted, total: stats.votes }, (current, active: boolean) => ({
    active, total: current.total + Number(active) - Number(current.active),
  }));
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [showSeverity, setShowSeverity] = useState(false);
  const ratingLabel = `${severityLabel(stats.median)} · ${stats.ratings} ${stats.ratings === 1 ? "rating" : "ratings"}`;

  function toggle() {
    setError("");
    start(async () => {
      const desired = !upvote.active;
      updateUpvote(desired);
      try {
        const failure = await toggleUpvoteAction(issueId, desired);
        if (failure) setError(failure.error);
        else if (desired && draft) clearIssueDraft(draft.actorId, draft.communityId);
      } catch { setError("The upvote could not be saved."); }
    });
  }

  function rate(severity: string) {
    setError("");
    start(async () => {
      const data = new FormData();
      data.set("severity", severity);
      try {
        const failure = await rateSeverityAction(issueId, null, data);
        if (failure) setError(failure.error);
        else setShowSeverity(false);
      } catch { setError("The rating could not be saved."); }
    });
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {readOnly ? <span className="inline-flex gap-1 rounded-md px-3 py-2"><ArrowUp size={16} aria-hidden="true" />{upvote.total}</span> : (
          <button type="button" aria-label={`Affects me too, ${upvote.total} ${upvote.total === 1 ? "vote" : "votes"}`} aria-pressed={upvote.active} disabled={pending} onClick={toggle}
            className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded-lg border border-[var(--border)] px-3 aria-pressed:border-[var(--accent)] aria-pressed:bg-[#e6f3ea]">
            <ArrowUp size={17} aria-hidden="true" />{upvote.total}
          </button>
        )}
        <Link href={`${href}#comments`} aria-label={`${stats.comments} comments`} className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded-lg px-3 hover:bg-[var(--canvas)]"><MessageSquare size={16} aria-hidden="true" />{stats.comments}</Link>
        {readOnly ? <span className="rounded-full bg-[var(--canvas)] px-3 py-2" title={`Median severity ${stats.median} out of 4`}>{ratingLabel}</span>
          : <button type="button" className="min-h-10 rounded-full bg-[var(--canvas)] px-3 font-semibold" aria-expanded={showSeverity}
            title={`Median severity ${stats.median} out of 4`} onClick={() => setShowSeverity((visible) => !visible)}>{ratingLabel}</button>}
      </div>
      {showSeverity && !readOnly && (
        <div className="flex flex-wrap gap-2" aria-label="Rate severity">
          {levels.map((level, index) => (
            <button type="button" className="button button-secondary" key={level} disabled={pending} onClick={() => rate(level)}>{SEVERITY_LABELS[index]}</button>
          ))}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-[var(--error)]">{error}</p>}
    </div>
  );
}
