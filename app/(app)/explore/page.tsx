import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { exploreCommunities, listMyCommunities } from "@/lib/services/communities";
import { requireUser } from "@/lib/session";
import { joinOpenAction } from "../actions";

export const metadata = { title: "Explore" };

export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const [{ q }, user] = await Promise.all([searchParams, requireUser()]);
  const query = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const [communities, { memberships, pending }] = await Promise.all([
    exploreCommunities(query), listMyCommunities(user.id),
  ]);
  const joined = new Set(memberships.map(({ community }) => community.id));
  const waiting = new Set(pending.map(({ community }) => community.id));
  return (
    <div className="max-w-3xl">
      <header className="feature-panel flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6 sm:p-8">
        <div><h1 className="text-3xl font-bold tracking-tight">Explore</h1><p className="mt-2 text-sm text-[var(--muted)]">Find a community to take part in.</p></div>
        <Link className="text-link text-sm" href="/communities/join">Have an invite code?</Link>
      </header>
      <form className="mt-6 flex items-end gap-3" action="/explore">
        <label className="form-field min-w-0 flex-1">Find a community<input name="q" type="search" maxLength={80} defaultValue={query} /></label>
        <button className="button" type="submit">Search</button>
      </form>
      <ul className="mt-6 grid gap-3">
        {communities.map((community) => (
          <li key={community.id} className="content-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div>
              <Link className="text-link" href={`/communities/${community.id}`}>{community.name}</Link>
              <p className="mt-1 text-sm text-[var(--muted)]">{community.typeTag ? `${community.typeTag} · ` : ""}{community._count.memberships} members</p>
            </div>
            {joined.has(community.id) || waiting.has(community.id) || community.joinMode === "APPROVAL" ? (
              <Link className="button button-secondary" href={`/communities/${community.id}`}>
                {joined.has(community.id) ? "Open" : waiting.has(community.id) ? "View request" : "Request"}
              </Link>
            ) : (
              <ActionForm action={joinOpenAction.bind(null, community.id)}><SubmitButton>Join</SubmitButton></ActionForm>
            )}
          </li>
        ))}
      </ul>
      {!communities.length && <p className="mt-6 text-[var(--muted)]">No communities found.</p>}
    </div>
  );
}
