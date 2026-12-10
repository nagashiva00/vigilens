import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { requireUser } from "@/lib/session";
import { updateProfileAction } from "../actions";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser();
  return (
    <div className="max-w-xl">
      <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
      <div className="mt-6 rounded-2xl border border-[var(--border)] bg-white p-5 sm:p-7">
        <ActionForm action={updateProfileAction}>
          <label className="form-field">Name<input name="name" defaultValue={user.name} required maxLength={100} autoComplete="name" /></label>
          <div>
            <p className="text-sm font-semibold">Email</p>
            <p className="mt-1 break-all text-sm text-[var(--muted)]">{user.email}</p>
          </div>
          <div><SubmitButton>Save profile</SubmitButton></div>
        </ActionForm>
      </div>
      <Link className="text-link mt-5 inline-block text-sm" href="/settings">Manage signed-in devices</Link>
    </div>
  );
}
