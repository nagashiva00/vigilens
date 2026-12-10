"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AttachmentPicker, type Attachment } from "@/components/attachment-picker";
import type { ActionResult } from "@/lib/action-result";

type Mode = "update" | "resolve" | "not-actionable" | "progress" | "estimate";
const titles: Record<Mode, string> = {
  update: "Post update", resolve: "Mark resolved", "not-actionable": "Mark not actionable",
  progress: "Mark in progress", estimate: "Save expected resolution date",
};

export function IssueWorkForm({ mode, communityId, issueId, draftKey, action, priorEstimate, photoLimit, videoLimit }: {
  mode: Mode; communityId: string; issueId: string; draftKey: string;
  action: (state: ActionResult, form: FormData) => Promise<ActionResult>;
  priorEstimate?: boolean;
  photoLimit?: number;
  videoLimit?: number;
}) {
  const [estimate, setEstimate] = useState("");
  const [formKey, setFormKey] = useState(draftKey);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const includesDate = mode === "progress" || mode === "estimate";
  const noteRequired = mode === "resolve" || mode === "not-actionable" || mode === "update" || Boolean(priorEstimate && estimate);
  const noteLabel = mode === "update" ? "Update" : mode === "resolve" ? "Resolution note" : "Reason";
  return (
    <ActionForm action={action} onSuccess={() => { setAttachments([]); setFormKey(crypto.randomUUID()); setEstimate(""); }}>
      <input type="hidden" name="draftKey" value={formKey} />
      {mode === "resolve" && <input type="hidden" name="next" value="RESOLVED" />}
      {mode === "progress" && <input type="hidden" name="next" value="IN_PROGRESS" />}
      {mode === "not-actionable" && <input type="hidden" name="next" value="NOT_ACTIONABLE" />}
      {includesDate && <label className="form-field">Expected resolution date
        <input type="datetime-local" required={mode === "estimate"} value={estimate} onChange={(event) => setEstimate(event.target.value)} />
        <input type="hidden" name="estimate" value={estimate ? new Date(estimate).toISOString() : ""} />
      </label>}
      {(noteRequired || !includesDate) && <label className="form-field">{noteLabel}
        <textarea name={mode === "update" ? "content" : "note"} rows={3} required={noteRequired} maxLength={4000} />
      </label>}
      {(mode === "resolve" || mode === "update") && <AttachmentPicker
        context={{ communityId, issueId, draftKey: formKey, purpose: mode === "resolve" ? "PROOF" : "UPDATE" }}
        attachments={attachments} onChange={setAttachments} onPending={setUploading}
        videoLimit={mode === "resolve" ? 0 : videoLimit} photoLimit={photoLimit}
      />}
      {uploading ? <p className="text-sm" role="status">Wait for the attachment to finish.</p> : <div><SubmitButton>{titles[mode]}</SubmitButton></div>}
    </ActionForm>
  );
}
