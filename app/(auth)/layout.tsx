import type { ReactNode } from "react";
import Link from "next/link";
import { Brand } from "@/components/brand";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[5fr_6fr]">
      <aside className="auth-panel hidden flex-col justify-between p-12 text-white lg:flex xl:p-16">
        <Brand />
        <div className="max-w-xl py-20">
          <p className="text-5xl font-semibold leading-tight tracking-tight xl:text-6xl">
            A place to report what needs fixing.
          </p>
          <p className="mt-5 max-w-sm text-lg leading-relaxed text-[#d9e9df]">
            Report an issue in your community, see who is working on it, and follow it through resolution.
          </p>
        </div>
        <div aria-hidden="true" />
      </aside>
      <main className="flex flex-col justify-center px-6 py-12 sm:px-10">
        <div className="mx-auto w-full max-w-[25rem]">
          <div className="mb-10 lg:hidden"><Brand /></div>
          {children}
          <footer className="mt-4 text-sm"><Link href="/privacy" className="text-link inline-flex min-h-11 items-center">Privacy policy</Link></footer>
        </div>
      </main>
    </div>
  );
}
