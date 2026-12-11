import Link from "next/link";
import { IssueCard } from "./issue-card";
import { SEVERITY_LABELS, severityLabel } from "@/lib/issue-rules";
import type { IssueCardData } from "@/lib/services/issue-queries";

export function IssueFeed({ cards, next, delayed = false, back, empty }: {
  cards: IssueCardData[];
  next?: string;
  delayed?: boolean;
  back?: string;
  empty: string;
}) {
  if (!cards.length) return <p className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center text-sm text-[var(--muted)]">{empty}</p>;
  return (
    <div className="grid gap-4">
      {delayed ? [...SEVERITY_LABELS].reverse().map((label) => {
        const group = cards.filter(({ stats }) => severityLabel(stats.median) === label);
        if (!group.length) return null;
        return <section key={label} className="grid gap-3" aria-label={`${label} severity`}><h2 className="font-semibold">{label}</h2>{group.map((issue) => <IssueCard key={issue.id} issue={issue} back={back} />)}</section>;
      }) : cards.map((issue) => <IssueCard key={issue.id} issue={issue} back={back} />)}
      {next && <Link className="button button-secondary justify-self-start" href={next}>Next page</Link>}
    </div>
  );
}
