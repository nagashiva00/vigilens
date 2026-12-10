import Link from "next/link";
import { randomUUID } from "node:crypto";
import { ProfileForm } from "@/components/profile-form";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser();
  const image = user.image && /^\/api\/media\/[A-Za-z0-9_-]+$/.test(user.image) ? user.image : null;
  return (
    <div className="max-w-xl">
      <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
      <div className="mt-6 rounded-2xl border border-[var(--border)] bg-white p-5 sm:p-7">
        <ProfileForm name={user.name} email={user.email} image={image} draftKey={randomUUID()} />
      </div>
      <Link className="text-link mt-5 inline-block text-sm" href="/settings">Manage signed-in devices</Link>
    </div>
  );
}
