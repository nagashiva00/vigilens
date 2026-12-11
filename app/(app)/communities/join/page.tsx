import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { joinInviteAction } from "../../actions";

export const metadata = { title: "Join with an invite code" };

export default async function InvitePage({ searchParams }: PageProps<"/communities/join">) {
  const { code } = await searchParams;
  return (
    <div className="max-w-xl">
      <Link className="text-link text-sm" href="/explore">Back to Explore</Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Join with an invite code</h1>
      <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
        <ActionForm action={joinInviteAction}>
          <label className="form-field">
            Invite code
            <input name="code" required maxLength={24} autoComplete="off" spellCheck={false} defaultValue={typeof code === "string" ? code.slice(0, 24) : ""} />
          </label>
          <div><SubmitButton>Join community</SubmitButton></div>
        </ActionForm>
      </div>
    </div>
  );
}
