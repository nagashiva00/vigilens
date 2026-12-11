"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Film, ImagePlus, X } from "lucide-react";
import { MAX_PHOTO_BYTES, MAX_VIDEO_BYTES } from "@/lib/constants";

export type Attachment = { id: string; name: string; type: "PHOTO" | "VIDEO" };
export type AttachmentContext = {
  communityId: string | null;
  issueId: string | null;
  draftKey: string;
  purpose: "ISSUE" | "UPDATE" | "PROOF" | "AVATAR" | "COMMUNITY";
};

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

async function providerError(response: Response) {
  const data = await response.json().catch(() => null) as { error?: string } | null;
  return typeof data?.error === "string" ? data.error : "The media request failed. Try again.";
}

async function verify(id: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, attempt * 1300));
    const result = await fetch(`/api/uploads/${id}/verify`, { method: "POST" });
    if (result.status === 200) return;
    if (result.status !== 202) throw new Error(await providerError(result));
  }
  throw new Error("The file is still processing. Try verifying it again.");
}

export function AttachmentPicker({ context, attachments, onChange, onPending, photoLimit = 5, videoLimit = 1 }: {
  context: AttachmentContext;
  attachments: Attachment[];
  onChange: (value: Attachment[]) => void;
  onPending: (value: boolean) => void;
  photoLimit?: number;
  videoLimit?: number;
}) {
  const [pending, setPending] = useState(false);
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState<Attachment | null>(null);
  const active = useRef(false);

  async function upload(file: File, type: Attachment["type"]) {
    if (active.current) return;
    const maximum = type === "PHOTO" ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES;
    if (file.size > maximum || !file.size) {
      setError(type === "PHOTO" ? "Photos must be between 1 byte and 10 MB." : "Videos must be between 1 byte and 50 MB.");
      return;
    }
    active.current = true;
    onPending(true);
    setPending(true);
    setError("");
    setProcessing(null);
    try {
      const started = await fetch("/api/uploads", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...context, bytes: file.size, type }),
      });
      if (!started.ok) throw new Error(await providerError(started));
      const { id, url, fields } = await started.json() as { id: string; url: string; fields: Record<string, string | number> };
      const provider = new URL(url);
      if (provider.protocol !== "https:" || provider.hostname !== "api.cloudinary.com") throw new Error("Unexpected upload destination.");
      const form = new FormData();
      for (const [key, value] of Object.entries(fields)) form.set(key, String(value));
      form.set("file", file);
      const response = await fetch(provider, { method: "POST", body: form });
      const receipt = await response.json().catch(() => null) as { status?: string } | null;
      if (!response.ok || receipt?.status !== "pending") throw new Error("The media provider did not accept the upload.");
      const attachment = { id, name: file.name, type };
      setProcessing(attachment);
      await verify(id);
      onChange([...attachments, attachment]);
      setProcessing(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "The upload failed.");
    } finally {
      active.current = false;
      onPending(false);
      setPending(false);
    }
  }

  async function retry() {
    if (active.current || !processing) return;
    active.current = true;
    onPending(true);
    setPending(true);
    setError("");
    try {
      await verify(processing.id);
      onChange([...attachments, processing]);
      setProcessing(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "The upload could not be verified.");
    } finally {
      active.current = false;
      onPending(false);
      setPending(false);
    }
  }

  return (
    <fieldset className="grid gap-3">
      <legend className="mb-2 text-sm font-semibold">{context.purpose === "PROOF" ? "Proof photos" : context.purpose === "AVATAR" ? "Profile photo" : context.purpose === "COMMUNITY" ? "Community photo" : "Attachments"} <span className="font-normal text-[var(--muted)]">Optional</span></legend>
      <div className="flex flex-wrap gap-2">
        {photoLimit > 0 && attachments.filter(({ type }) => type === "PHOTO").length < photoLimit && (
          <label className="button button-secondary relative cursor-pointer focus-within:outline-2">
            <ImagePlus size={17} aria-hidden="true" /> Add photo
            <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif" disabled={!ready || pending} onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (file) void upload(file, "PHOTO").finally(() => { input.value = ""; });
            }} />
          </label>
        )}
        {videoLimit > 0 && attachments.filter(({ type }) => type === "VIDEO").length < videoLimit && (
          <label className="button button-secondary relative cursor-pointer focus-within:outline-2">
            <Film size={17} aria-hidden="true" /> Add video
            <input className="sr-only" type="file" accept="video/mp4,video/quicktime,video/webm" disabled={!ready || pending} onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (file) void upload(file, "VIDEO").finally(() => { input.value = ""; });
            }} />
          </label>
        )}
      </div>
      <p className="text-sm text-[var(--muted)]">Photos up to 10 MB{videoLimit > 0 ? ". One video up to 50 MB and 60 seconds." : "."}</p>
      {attachments.length > 0 && <ul className="grid gap-2">
        {attachments.map((asset) => (
          <li key={asset.id} className="flex items-center gap-2 rounded-lg bg-[var(--canvas)] px-3 py-2 text-sm">
            <input type="hidden" name="uploadId" value={asset.id} />
            <span className="min-w-0 flex-1 truncate">{asset.name}</span>
            <button type="button" className="grid size-11 place-items-center rounded-md" aria-label={`Remove ${asset.name}`} disabled={pending} onClick={() => onChange(attachments.filter(({ id }) => id !== asset.id))}><X size={16} aria-hidden="true" /></button>
          </li>
        ))}
      </ul>}
      {pending && <p role="status" className="text-sm">Uploading and checking the attachment…</p>}
      {error && <p role="alert" className="text-sm text-[var(--error)]">{error}</p>}
      {processing && !pending && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="button button-secondary" onClick={() => void retry()}>Check upload again</button>
          <button type="button" className="button button-secondary" onClick={() => { setProcessing(null); setError(""); }}>Discard upload</button>
        </div>
      )}
    </fieldset>
  );
}
