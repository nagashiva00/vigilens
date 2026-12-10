"use client";

import Image from "next/image";
import { useState } from "react";
import { updateProfileAction } from "@/app/(app)/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AttachmentPicker, type Attachment } from "@/components/attachment-picker";

export function ProfileForm({ name, email, image, draftKey }: { name: string; email: string; image: string | null; draftKey: string }) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [key, setKey] = useState(draftKey);
  return <ActionForm action={updateProfileAction} onSuccess={() => { setAttachments([]); setKey(crypto.randomUUID()); }}>
    <label className="form-field">Name<input name="name" defaultValue={name} required maxLength={100} autoComplete="name" /></label>
    <div>
      <p className="text-sm font-semibold">Email</p>
      <p className="mt-1 break-all text-sm text-[var(--muted)]">{email}</p>
    </div>
    {image && <div className="flex items-center gap-3">
      <Image width={56} height={56} src={`${image}?size=thumbnail`} unoptimized className="aspect-square rounded-full object-cover" alt="Current profile photo" />
      {!attachments.length && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="removePhoto" /> Remove current photo</label>}
    </div>}
    <input type="hidden" name="draftKey" value={key} />
    <AttachmentPicker context={{ communityId: null, issueId: null, draftKey: key, purpose: "AVATAR" }}
      attachments={attachments} onChange={setAttachments} onPending={setUploading} photoLimit={1} videoLimit={0} />
    {!uploading && <div><SubmitButton>Save profile</SubmitButton></div>}
  </ActionForm>;
}
