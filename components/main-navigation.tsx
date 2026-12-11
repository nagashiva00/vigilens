"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Compass, House, Users } from "lucide-react";

const links = [
  { href: "/", name: "Home", Icon: House },
  { href: "/explore", name: "Explore", Icon: Compass },
  { href: "/communities", name: "Communities", Icon: Users },
  { href: "/notifications", name: "Notifications", Icon: Bell },
];

export function MainNavigation() {
  const path = usePathname();
  return <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-[var(--border)] bg-[var(--surface)] px-2 py-2 md:static md:mt-10 md:grid-cols-1 md:gap-2 md:border-0 md:p-0">
    {links.map(({ href, name, Icon }) => {
      const active = href === "/" ? path === href : path === href || path.startsWith(`${href}/`);
      return <Link href={href} key={href} aria-current={active ? "page" : undefined}
        className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl px-1 text-xs font-medium transition-colors md:flex-row md:justify-start md:gap-3 md:px-4 md:py-3 md:text-sm ${active ? "bg-[#153d48] text-[#a8f2f2]" : "text-[var(--muted)] hover:bg-[#1c353d] hover:text-[var(--ink)]"}`}>
        <Icon size={19} aria-hidden="true" />{name}
      </Link>;
    })}
  </nav>;
}
