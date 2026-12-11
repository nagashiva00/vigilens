import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { Brand } from "@/components/brand";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  const supportEmail = z.email().safeParse(process.env.VIGILENS_PUBLIC_SUPPORT_EMAIL?.trim());

  return (
    <main className="mx-auto max-w-3xl px-6 py-10 sm:px-10 sm:py-14">
      <Link href="/login" className="inline-flex min-h-11 items-center" aria-label="Vigilens sign in"><Brand /></Link>
      <h1 className="mt-8 text-3xl font-bold tracking-tight">Privacy policy</h1>
      <div className="mt-4 space-y-6 leading-relaxed text-[var(--muted)]">
        <p>Vigilens lets you report local issues, participate in your communities, and follow issues through resolution.</p>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-[var(--ink)]">Accounts and Google sign-in</h2>
          <p>Vigilens uses your name and email address to create and manage your account. If you choose a password, Vigilens stores a password hash and uses your email to verify your account or send a password reset link. A session cookie keeps you signed in.</p>
          <p>If you choose Google sign-in, Google provides an account identifier, your email and verification status, and basic profile details such as your name and profile picture. Vigilens stores the linked account record and authentication tokens supplied by Google. It uses this information for sign-in, account linking, and your Vigilens profile.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-[var(--ink)]">Community activity</h2>
          <p>Vigilens stores your memberships and contributions, including issue descriptions, comments, votes, photos, videos, and any location you add to an issue. Community members can see content allowed by their access, including eligible archived content. Administrators can review flagged and hidden content for moderation.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-[var(--ink)]">Service providers</h2>
          <p>Vercel hosts the app and captures operational logs. Neon stores application and account records. Cloudinary stores uploaded images and videos, which Vigilens serves according to community access. Resend delivers account emails. Upstash stores hashed rate-limit identifiers. If you open the map, your browser requests tiles from OpenStreetMap. When configured, Sentry receives filtered error and stack-trace information.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-[var(--ink)]">Your choices and contact</h2>
          <p>You can update your profile and sign out other devices in Vigilens. You can also revoke Vigilens’ access from your Google Account settings.</p>
          {supportEmail.success && <p>For questions or requests about your data, email <a className="text-link break-all" href={`mailto:${supportEmail.data}`}>{supportEmail.data}</a>.</p>}
        </section>
      </div>
    </main>
  );
}
