import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  return <AuthForm mode="reset" token={typeof token === "string" ? token : undefined} />;
}
