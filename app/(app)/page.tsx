import Link from "next/link";
import { IssueFeed } from "@/components/issue-feed";
import { RouteTabs } from "@/components/route-tabs";
import { listMyCommunities } from "@/lib/services/communities";
import { issueFeed } from "@/lib/services/issue-queries";
import { requireUser } from "@/lib/session";

export default async function Home({ searchParams }: PageProps<"/">) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const { memberships } = await listMyCommunities(user.id);
  const tab = query.tab === "updates" ? "updates" : "open";
  const feed = memberships.length ? await issueFeed(user.id, { home: tab }, "recent", typeof query.after === "string" ? query.after.slice(0, 128) : undefined) : null;

  return (
    <div className="max-w-3xl">
      <h1 className="text-3xl font-bold tracking-tight">Home</h1>
      {feed ? (
        <section className="mt-6 grid gap-4">
          <RouteTabs id="home" label="Home feed" selected={tab} tabs={[
            { id: "open", label: "Open", href: "/?tab=open" },
            { id: "updates", label: "Updates", href: "/?tab=updates" },
          ]}>
            <IssueFeed cards={feed.cards} next={feed.nextCursor ? `/?tab=${tab}&after=${encodeURIComponent(feed.nextCursor)}` : undefined} back={tab === "open" ? "home-open" : "home-updates"} empty={tab === "open" ? "No open issues in your communities." : "No recent updates in your communities."} />
          </RouteTabs>
        </section>
      ) : (
        <section className="mt-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
          <h2 className="text-lg font-semibold">Join your first community</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Find an existing community or create one for your group.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link className="button" href="/explore">Explore communities</Link>
            <Link className="button button-secondary" href="/communities/new">Create a community</Link>
          </div>
        </section>
      )}
    </div>
  );
}
