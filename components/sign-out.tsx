"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignOut() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function signOut() {
    setPending(true);
    setError(false);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error("Sign-out failed");
      window.location.replace("/login");
    } catch {
      setPending(false);
      setError(true);
    }
  }

  return (
    <div>
      <button className="button button-secondary" type="button" disabled={pending} onClick={signOut}>
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-[var(--error)]">Sign-out failed. Try again.</p>}
    </div>
  );
}
