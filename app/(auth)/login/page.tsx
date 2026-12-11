import { AuthForm } from "@/components/auth-form";
import { googleEnv } from "@/lib/env";
import { returnPath } from "@/lib/return-path";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { verified, reset, next } = await searchParams;
  return (
    <>
      {(verified === "1" || reset === "1") && (
        <p role="status" className="mb-4 text-sm text-[var(--accent)]">
          {reset === "1" ? "Password updated. Sign in with your new password." : "You can now sign in with your verified email."}
        </p>
      )}
      <AuthForm mode="login" destination={returnPath(next)} googleEnabled={Boolean(googleEnv())} />
    </>
  );
}
