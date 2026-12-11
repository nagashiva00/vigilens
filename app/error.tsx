"use client";

import { captureException } from "@sentry/nextjs";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SENTRY_DSN && !error.digest) captureException(error);
  }, [error]);
  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="mt-2">Vigilens couldn’t complete the request.</p>
      <button className="button mt-4" type="button" onClick={reset}>Try again</button>
    </main>
  );
}
