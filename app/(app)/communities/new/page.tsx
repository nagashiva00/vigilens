import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { createCommunityAction } from "../../actions";

const modes = [
  { value: "INVITE", label: "Invite code", description: "People join with a code you share." },
  { value: "OPEN", label: "Open", description: "People can find and join the community in Explore." },
  { value: "APPROVAL", label: "Approval", description: "An administrator reviews requests to join." },
];

export const metadata = { title: "Create community" };

export default function NewCommunityPage() {
  return (
    <div className="max-w-2xl">
      <Link className="text-link text-sm" href="/communities">Back to Communities</Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Create community</h1>
      <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
        <ActionForm action={createCommunityAction}>
          <label className="form-field">Name<input name="name" required maxLength={100} /></label>
          <label className="form-field">Description <span className="font-normal text-[var(--muted)]">Optional</span><textarea name="description" rows={4} maxLength={1000} /></label>
          <label className="form-field">Type <span className="font-normal text-[var(--muted)]">Optional, descriptive only</span><input name="typeTag" maxLength={40} placeholder="Apartment, hostel, classroom…" /></label>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-semibold">How people join</legend>
            {modes.map((mode) => (
              <label key={mode.value} className="flex min-h-14 items-center gap-3 rounded-lg border border-[var(--border)] p-3 has-checked:border-[var(--accent)] has-checked:bg-[var(--canvas)]">
                <input name="joinMode" type="radio" value={mode.value} defaultChecked={mode.value === "INVITE"} />
                <span><span className="block text-sm font-semibold">{mode.label}</span><span className="text-sm text-[var(--muted)]">{mode.description}</span></span>
              </label>
            ))}
          </fieldset>
          <div><SubmitButton>Create community</SubmitButton></div>
        </ActionForm>
      </div>
    </div>
  );
}
