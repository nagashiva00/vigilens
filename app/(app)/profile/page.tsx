import Link from "next/link";
import { randomUUID } from "node:crypto";
import { ProfileForm } from "@/components/profile-form";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const [user, { welcome }] = await Promise.all([requireUser(), searchParams]);
  const image = user.image && /^\/api\/media\/[A-Za-z0-9_-]+$/.test(user.image) ? user.image : null;
  return (
    <div className="max-w-xl">
      <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
      {welcome === "1" && <p className="mt-3 text-sm text-[var(--muted)]">Add a profile photo if you’d like, or <Link className="text-link" href="/">continue to Home</Link>.</p>}
      <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
        <ProfileForm name={user.name} email={user.email} image={image} draftKey={randomUUID()} />
      </div>
      <Link className="text-link mt-5 inline-block text-sm" href="/settings">Manage signed-in devices</Link>
    </div>
  );
}
