import type { ReactNode } from "react";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { MainNavigation } from "@/components/main-navigation";
import { RouteFocus } from "@/components/route-focus";
import { SignOut } from "@/components/sign-out";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <div className="mx-auto min-h-dvh max-w-7xl md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-[var(--surface)] focus:p-3">Skip to content</a>
      <aside className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-5 py-3 md:h-dvh md:flex-col md:items-stretch md:justify-start md:border-r md:border-b-0 md:px-6 md:py-8">
        <Link href="/" aria-label="Vigilens home"><Brand /></Link>
        <MainNavigation />
        <div className="flex items-center gap-2 md:mt-auto md:block md:border-t md:border-[var(--border)] md:pt-5">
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
