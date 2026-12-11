import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { requireUser } from "@/lib/session";
import { listMyCommunities } from "@/lib/services/communities";
import { communityActivity } from "@/lib/services/issue-queries";

export const metadata = { title: "Communities" };

export default async function CommunitiesPage() {
  const { id } = await requireUser();
  const [{ memberships, pending, archived }, activity] = await Promise.all([listMyCommunities(id), communityActivity(id)]);
  const sorted = memberships.toSorted((left, right) =>
    (activity.get(right.community.id)?.latest.getTime() ?? 0) - (activity.get(left.community.id)?.latest.getTime() ?? 0));
  return (
    <div className="max-w-3xl">
      <header className="feature-panel flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6 sm:p-8">
        <div><h1 className="text-3xl font-bold tracking-tight">Communities</h1><p className="mt-2 text-sm text-[var(--muted)]">Your communities and their latest activity.</p></div>
        <Link className="button" href="/communities/new">Create community</Link>
      </header>
      <div className="mt-6 grid gap-3">
        {sorted.map(({ role, community }) => (
          <Link key={community.id} className="content-card flex items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5" href={`/communities/${community.id}`}>
            {community.photoId ? <Image src={`/api/media/${community.photoId}?size=thumbnail`} width={56} height={56} alt="" unoptimized className="size-14 shrink-0 rounded-xl object-cover" /> : <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-xl bg-[#20414a] text-xl font-bold text-[var(--accent)]">{community.name.trim().charAt(0).toUpperCase()}</span>}
            <span className="min-w-0 flex-1"><span className="block break-words font-semibold">{community.name}</span>
              <span className="mt-1 block text-sm text-[var(--muted)]">{community.typeTag ? `${community.typeTag} · ` : ""}{role === "ADMIN" ? "Admin" : "Member"}</span>
              {!!activity.get(community.id)?.unread && <span className="mt-2 inline-block rounded-full bg-[#20414a] px-2.5 py-1 text-xs font-semibold text-[var(--accent)]">{activity.get(community.id)?.unread} new</span>}
            </span>
            <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-[var(--muted)]" />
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
