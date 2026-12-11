import { AuthForm } from "@/components/auth-form";
import { googleEnv } from "@/lib/env";

export const metadata = { title: "Create an account" };

export default function SignupPage() {
  return <AuthForm mode="signup" googleEnabled={Boolean(googleEnv())} />;
}
