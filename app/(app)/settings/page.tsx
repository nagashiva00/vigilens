import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { getAuth } from "@/lib/auth";
import { getSession } from "@/lib/session";
import { revokeDeviceAction } from "../actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const active = await getSession();
  if (!active) redirect("/login");
  const sessions = await getAuth().api.listSessions({ headers: await headers() });
  const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
      <section className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
        <h2 className="font-semibold">Signed-in devices</h2>
        <ul className="mt-3 divide-y divide-[var(--border)]">
          {sessions.map((session) => (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <p className="text-sm font-semibold">{session.id === active.session.id ? "Current device" : "Other session"}</p>
                <p className="mt-1 text-sm text-[var(--muted)]">Started {date.format(session.createdAt)} UTC</p>
              </div>
              {session.id !== active.session.id && <ActionForm action={revokeDeviceAction.bind(null, session.id)}><SubmitButton secondary>Sign out this device</SubmitButton></ActionForm>}
            </li>
          ))}
        </ul>
      </section>
      <Link href="/privacy" className="text-link mt-4 inline-flex min-h-11 items-center text-sm">Privacy policy</Link>
    </div>
  );
}
