import Link from "next/link";
import { Plus } from "lucide-react";
import { IssueFeed } from "@/components/issue-feed";
import { ACTIVE_ISSUE_STATUSES, STATUS_LABELS, type IssueStatus } from "@/lib/issue-rules";
import { issueFeed, type FeedSection, type FeedSort } from "@/lib/services/issue-queries";

const tabs: Record<FeedSection, string> = { active: "Active", delayed: "Delayed", resolved: "Resolved", closed: "Closed" };
const sorts: Record<FeedSort, string> = { recent: "Recent", severity: "Severity", upvotes: "Upvotes" };

export async function CommunityIssueFeed({ userId, communityId, query, archived = false }: {
  userId: string;
  communityId: string;
  archived?: boolean;
  query: Record<string, string | string[] | undefined>;
}) {
  const selected = typeof query.tab === "string" && Object.hasOwn(tabs, query.tab) ? query.tab as FeedSection : "active";
  const section = archived && !query.tab ? "closed" : selected;
  const sort = typeof query.sort === "string" && Object.hasOwn(sorts, query.sort) ? query.sort as FeedSort : "recent";
  const status = ACTIVE_ISSUE_STATUSES.find((value) => value === query.status) as IssueStatus | undefined;
  const cursor = typeof query.after === "string" ? query.after.slice(0, 128) : undefined;
  const { cards, nextCursor } = await issueFeed(userId, { communityId, section, status }, sort, cursor);
  const base = `/communities/${communityId}`;
  const filters = new URLSearchParams({ tab: section, sort });
  if (status) filters.set("status", status);
  if (nextCursor) filters.set("after", nextCursor);

  return (
    <section className="mt-6 grid gap-4" aria-label="Community issues">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <nav aria-label="Issue sections" className="flex flex-wrap gap-2">
          {Object.entries(tabs).map(([tab, label]) =>
            <Link key={tab} href={`${base}?tab=${tab}`} aria-current={tab === section ? "page" : undefined} className={`button ${tab === section ? "" : "button-secondary"}`}>{label}</Link>,
          )}
        </nav>
        {!archived && <Link className="button" href={`${base}/report`}><Plus size={17} aria-hidden="true" />Report issue</Link>}
      </div>
      {section === "active" && (
        <form action={base} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="tab" value="active" />
          <label className="form-field">Status
            <select name="status" defaultValue={status ?? ""}>
              <option value="">All statuses</option>
              {ACTIVE_ISSUE_STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
            </select>
          </label>
          <label className="form-field">Sort by
            <select name="sort" defaultValue={sort}>{Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
          </label>
          <button type="submit" className="button button-secondary">Apply</button>
        </form>
      )}
      <IssueFeed cards={cards} delayed={section === "delayed"} back={section}
        empty={section === "delayed" ? "No issues are delayed." : `No issues in ${tabs[section].toLowerCase()}.`}
        next={nextCursor ? `${base}?${filters}` : undefined} />
    </section>
  );
}
