"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

type Mode = "login" | "signup" | "forgot" | "reset";

const labels = {
  login: { title: "Sign in", description: "Report local issues and follow their progress with your community.", submit: "Sign in" },
  signup: { title: "Create an account", description: "Join a community to report and track local issues.", submit: "Create account" },
  forgot: { title: "Reset your password", description: "Enter your account email to request a reset link.", submit: "Send reset link" },
  reset: { title: "Choose a new password", description: "Use at least 8 characters.", submit: "Update password" },
};
const verificationReturn = "/login?verified=1&next=%2Fprofile%3Fwelcome%3D1";
const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function AuthForm({ mode, token, destination = "/", googleEnabled = false, testEmail = false }: {
  mode: Mode; token?: string; destination?: string; googleEnabled?: boolean; testEmail?: boolean;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [unverified, setUnverified] = useState("");
  const copy = labels[mode];
  const canUseGoogle = googleEnabled && (mode === "login" || mode === "signup");

  async function run(operation: () => Promise<void>) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      await operation();
    } catch {
      setError("The request could not be completed. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    setUnverified("");

    void run(async () => {
      if (mode === "login") {
        const { error } = await authClient.signIn.email({ email, password });
        if (!error) {
          router.replace(destination);
        } else if (error.code === "EMAIL_NOT_VERIFIED") {
          setUnverified(email);
          setError("Verify your email before signing in.");
        } else {
          setError("Sign-in failed. Check your email and password and try again.");
        }
      } else if (mode === "signup") {
        const name = String(fields.get("name") ?? "").trim();
        if (!name) return setError("Enter your name.");
        const { error } = await authClient.signUp.email({ name, email, password, callbackURL: verificationReturn });
        if (error) return setError("Account creation failed. Check the details or try signing in.");
        setMessage("Check your inbox for a link to verify your email.");
      } else if (mode === "forgot") {
        const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
        if (error) return setError("Reset request failed. Try again in a moment.");
        setMessage("If an account exists for that address, you’ll receive a reset link.");
      } else if (token) {
        const { error } = await authClient.resetPassword({ token, newPassword: password });
        if (error) return setError("Password reset failed. The link may have expired or already been used.");
        router.replace("/login?reset=1");
      }
    });
  }

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">{copy.title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{copy.description}</p>
      {testEmail && <p className="mt-3 text-sm text-[var(--muted)]">Email signup and password reset are currently available to the test account.</p>}
      {mode === "reset" && !token ? (
        <p className="mt-6">This link is invalid or expired. <Link className="text-link" href="/forgot-password">Request a new link</Link>.</p>
      ) : (
        <form method="post" onSubmit={submit} className="mt-7 grid gap-4">
          {mode === "signup" && (
            <label className="form-field">Name<input name="name" autoComplete="name" required maxLength={100} /></label>
          )}
          {mode !== "reset" && (
            <label className="form-field">Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          )}
          {mode !== "forgot" && (
            <label className="form-field">
              {mode === "reset" ? "New password" : "Password"}
              <input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? undefined : 8} maxLength={128} />
            </label>
          )}
          {mode === "login" && <Link className="text-link justify-self-end text-sm" href="/forgot-password">Forgot password?</Link>}
          <button className="button" disabled={!ready || pending} type="submit">{pending ? "Please wait…" : copy.submit}</button>
        </form>
      )}
      {canUseGoogle && (
        <button
          className="button button-secondary mt-3 w-full"
          disabled={!ready || pending}
          type="button"
          onClick={() => void run(async () => {
            const { error } = await authClient.signIn.social({ provider: "google", callbackURL: destination });
            if (error) setError("Google sign-in is unavailable. Try again in a moment.");
          })}
        >Continue with Google</button>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-[var(--error)]">{error}</p>}
      {message && <p role="status" className="mt-4 text-sm text-[var(--accent)]">{message}</p>}
      {unverified && (
        <button className="text-link mt-3 text-sm" disabled={pending} type="button" onClick={() => void run(async () => {
          const { error } = await authClient.sendVerificationEmail({ email: unverified, callbackURL: verificationReturn });
          if (error) return setError("Could not resend the verification link. Try again in a moment.");
          setUnverified("");
          setMessage("Check your inbox for a new verification link.");
        })}>Resend verification link</button>
      )}
      <p className="mt-7 text-sm text-[var(--muted)]">
        {mode === "login"
          ? <>New to Vigilens? <Link className="text-link" href="/signup">Create an account</Link></>
          : <Link className="text-link" href="/login">Back to sign in</Link>}
      </p>
    </>
  );
}
