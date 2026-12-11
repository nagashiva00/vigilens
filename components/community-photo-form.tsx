"use client";

import Image from "next/image";
import { useState } from "react";
import { updateCommunityPhotoAction } from "@/app/(app)/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AttachmentPicker, type Attachment } from "@/components/attachment-picker";

export function CommunityPhotoForm({ communityId, photoId, draftKey }: { communityId: string; photoId: string | null; draftKey: string }) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [key, setKey] = useState(draftKey);

  return <section aria-label="Community photo" className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
    <h2 className="mb-4 font-semibold">Community photo</h2>
    <ActionForm action={updateCommunityPhotoAction.bind(null, communityId)} onSuccess={() => { setAttachments([]); setKey(crypto.randomUUID()); }}>
      {photoId && <div className="grid gap-3">
        <Image src={`/api/media/${photoId}`} width={720} height={240} unoptimized alt="Current community photo" className="h-40 w-full rounded-lg object-cover" />
        {!attachments.length && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="removePhoto" /> Remove current photo</label>}
      </div>}
      <input type="hidden" name="draftKey" value={key} />
      <AttachmentPicker context={{ communityId, issueId: null, draftKey: key, purpose: "COMMUNITY" }} attachments={attachments} onChange={setAttachments} onPending={setUploading} photoLimit={1} videoLimit={0} />
      {!uploading && <div><SubmitButton>Save photo</SubmitButton></div>}
    </ActionForm>
  </section>;
}
