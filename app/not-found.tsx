import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-2xl font-bold">Page unavailable</h1>
      <p className="mt-2">Check the address or return to Home.</p>
      <Link className="button mt-4" href="/">Go to Home</Link>
    </main>
  );
}
