import Link from "next/link";
import { requireUser } from "@/lib/session";
import { listMyCommunities } from "@/lib/services/communities";

export const metadata = { title: "Communities" };

export default async function CommunitiesPage() {
  const { id } = await requireUser();
  const { memberships, pending, archived } = await listMyCommunities(id);
  return (
    <div className="max-w-3xl">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Communities</h1>
        <Link className="button" href="/communities/new">Create community</Link>
      </header>
      <div className="mt-6 grid gap-3">
        {memberships.map(({ role, community }) => (
          <Link key={community.id} className="block rounded-xl border border-[var(--border)] bg-white p-5 hover:border-[var(--accent)]" href={`/communities/${community.id}`}>
            <span className="font-semibold">{community.name}</span>
            <span className="mt-1 block text-sm text-[var(--muted)]">
              {community.typeTag ? `${community.typeTag} · ` : ""}{role === "ADMIN" ? "Admin" : "Member"}
            </span>
          </Link>
        ))}
        {!memberships.length && <p className="text-[var(--muted)]">You haven’t joined a community yet. <Link href="/explore" className="text-link">Find one in Explore</Link>.</p>}
      </div>
      {pending.length > 0 && (
        <section className="mt-8">
          <h2 className="font-semibold">Pending requests</h2>
          <ul className="mt-3 space-y-3">
            {pending.map(({ id, community }) => <li key={id}><Link className="text-link" href={`/communities/${community.id}`}>{community.name}</Link></li>)}
          </ul>
        </section>
      )}
      {archived.length > 0 && (
        <section className="mt-8">
          <h2 className="font-semibold">Archived communities</h2>
          <ul className="mt-3 space-y-3">
            {archived.map(({ community }) => <li key={community.id}><Link className="text-link" href={`/communities/${community.id}`}>{community.name}</Link></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
