import Link from "next/link";
import { listMyCommunities } from "@/lib/services/communities";
import { requireUser } from "@/lib/session";

export default async function Home() {
  const user = await requireUser();
  const { memberships } = await listMyCommunities(user.id);

  return (
    <div className="max-w-3xl">
      <h1 className="text-3xl font-bold tracking-tight">Home</h1>
      {memberships.length ? (
        <section className="mt-7 rounded-2xl border border-[var(--border)] bg-white p-6">
          <h2 className="font-semibold">Your communities</h2>
          <ul className="mt-3 space-y-2">
            {memberships.map(({ community }) => <li key={community.id}><Link className="text-link" href={`/communities/${community.id}`}>{community.name}</Link></li>)}
          </ul>
        </section>
      ) : (
        <section className="mt-7 rounded-2xl border border-[var(--border)] bg-white p-6 sm:p-8">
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
