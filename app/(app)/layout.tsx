import type { ReactNode } from "react";
import Link from "next/link";
import { Bell, Compass, House, Users } from "lucide-react";
import { Brand } from "@/components/brand";
import { RouteFocus } from "@/components/route-focus";
import { SignOut } from "@/components/sign-out";
import { requireUser } from "@/lib/session";

const links = [
  { href: "/", name: "Home", Icon: House },
  { href: "/explore", name: "Explore", Icon: Compass },
  { href: "/communities", name: "Communities", Icon: Users },
  { href: "/notifications", name: "Notifications", Icon: Bell },
];

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <div className="mx-auto min-h-dvh max-w-7xl md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-[var(--surface)] focus:p-3">Skip to content</a>
      <aside className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-5 py-3 md:h-dvh md:flex-col md:items-stretch md:justify-start md:border-r md:border-b-0 md:px-6 md:py-8">
        <Link href="/" aria-label="Vigilens home"><Brand /></Link>
        <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 grid grid-cols-4 border-t border-[var(--border)] bg-[var(--surface)] px-2 py-2 md:static md:mt-10 md:grid-cols-1 md:gap-1 md:border-0 md:p-0">
          {links.map(({ href, name, Icon }) => (
            <Link href={href} key={href} className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs font-medium hover:bg-[var(--canvas)] md:flex-row md:justify-start md:gap-3 md:px-3 md:text-sm">
              <Icon size={18} aria-hidden="true" />{name}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 md:mt-auto md:block">
          <Link href="/profile" className="text-link inline-flex min-h-11 items-center px-2 text-sm md:mb-3 md:flex md:px-0">
            <span className="md:hidden">Profile</span><span className="hidden truncate md:block">{user.name}</span>
          </Link>
          <SignOut />
        </div>
      </aside>
      <main id="content" tabIndex={-1} className="min-w-0 px-5 pt-8 pb-24 sm:px-8 md:px-12 md:py-12"><RouteFocus />{children}</main>
    </div>
  );
}
