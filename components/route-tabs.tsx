"use client";

import Link from "next/link";
import { useState, type KeyboardEvent, type ReactNode } from "react";

type Tab = { id: string; label: string; href: string };

export function RouteTabs({ id, label, tabs, selected, children, action }: {
  id: string;
  label: string;
  tabs: Tab[];
  selected: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const [focus, setFocus] = useState<{ selection: string; tab: string }>();

  function navigateTabs(event: KeyboardEvent<HTMLAnchorElement>, index: number) {
    const last = tabs.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = index ? index - 1 : last; break;
      case "ArrowRight": next = index < last ? index + 1 : 0; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      case " ": event.preventDefault(); event.currentTarget.click(); return;
      default: return;
    }
    event.preventDefault();
    document.getElementById(`${id}-tab-${tabs[next].id}`)?.focus();
  }

  return <div className="grid gap-4">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
        {tabs.map((tab, index) => <Link key={tab.id} id={`${id}-tab-${tab.id}`} role="tab" href={tab.href} scroll={false}
          aria-selected={tab.id === selected} aria-controls={`${id}-panel-${tab.id}`}
          tabIndex={tab.id === (focus?.selection === selected ? focus.tab : selected) ? 0 : -1}
          className={`button ${tab.id === selected ? "" : "button-secondary"}`}
          onFocus={() => setFocus({ selection: selected, tab: tab.id })} onKeyDown={(event) => navigateTabs(event, index)}>
          {tab.label}
        </Link>)}
      </div>
      {action}
    </div>
    {tabs.map((tab) => <div key={tab.id} id={`${id}-panel-${tab.id}`} role="tabpanel" aria-labelledby={`${id}-tab-${tab.id}`}
      tabIndex={tab.id === selected ? 0 : undefined} hidden={tab.id !== selected}>
      {tab.id === selected && children}
    </div>)}
  </div>;
}
