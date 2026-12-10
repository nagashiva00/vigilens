import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Request a password reset" };

export default function ForgotPasswordPage() {
  return <AuthForm mode="forgot" />;
}
