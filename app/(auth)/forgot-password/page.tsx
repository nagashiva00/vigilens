import { AuthForm } from "@/components/auth-form";
import { isAccountEmailTest } from "@/lib/env";

export const metadata = { title: "Request a password reset" };

export default function ForgotPasswordPage() {
  return <AuthForm mode="forgot" testEmail={isAccountEmailTest()} />;
}
