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
      <header className="feature-panel rounded-3xl px-6 py-7 sm:px-8 sm:py-9">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Home</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">Follow issues and updates from your communities.</p>
        {memberships.length > 0 && <Link href="/communities" className="mt-5 inline-flex min-h-11 items-center rounded-full border border-[#4b747c] px-4 text-sm font-semibold text-[var(--ink)] hover:bg-[#24434c]">{memberships.length} {memberships.length === 1 ? "community" : "communities"}</Link>}
      </header>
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
