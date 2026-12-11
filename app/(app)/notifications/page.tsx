import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { listNotifications } from "@/lib/services/notifications";
import { requireUser } from "@/lib/session";
import { readNotificationAction } from "../actions";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const notifications = await listNotifications(user.id);

  return (
    <div className="max-w-3xl">
      <header className="feature-panel rounded-3xl p-6 sm:p-8"><h1 className="text-3xl font-bold tracking-tight">Notifications</h1><p className="mt-2 text-sm text-[var(--muted)]">Updates from your communities and issues.</p></header>
      {notifications.length ? (
        <ul className="mt-6 grid gap-3">
          {notifications.map((item) => (
            <li key={item.id} className="content-card flex flex-wrap justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <div>
                {item.href ? <Link className="text-link text-sm" href={item.href}>{item.message}</Link> : <p className="text-sm">{item.message}</p>}
                <time className="mt-1 block text-sm text-[var(--muted)]" dateTime={item.createdAt.toISOString()}>
                  {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(item.createdAt)}
                </time>
              </div>
              {!item.readAt && <ActionForm action={readNotificationAction.bind(null, item.id)}><SubmitButton secondary>Mark as read</SubmitButton></ActionForm>}
            </li>
          ))}
        </ul>
      ) : <p className="mt-6 text-[var(--muted)]">You’re all caught up.</p>}
    </div>
  );
}
