"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

type Result = { error: string } | null;

export function ActionForm({ action, children }: {
  action: (state: Result, form: FormData) => Promise<Result>;
  children: ReactNode;
}) {
  const [result, submit] = useActionState(action, null);
  return (
    <form action={submit} className="grid gap-4">
      {children}
      {result && <p className="text-sm text-[var(--error)]" role="alert">{result.error}</p>}
    </form>
  );
}

export function SubmitButton({ children, secondary, name, value }: {
  children: ReactNode;
  secondary?: boolean;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={secondary ? "button button-secondary" : "button"} disabled={pending} name={name} value={value} type="submit">
      {pending ? "Please wait…" : children}
    </button>
  );
}
