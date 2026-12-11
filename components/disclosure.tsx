"use client";

import { useId, useState, type ReactNode } from "react";

export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <div>
    <button type="button" className="button button-secondary" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{label}</button>
    <div id={id} hidden={!open}>{children}</div>
  </div>;
}
