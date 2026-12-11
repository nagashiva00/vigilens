"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState, type FormEvent } from "react";
import { MapPin, X } from "lucide-react";
import { createIssueAction, editIssueAction } from "@/app/(app)/issue-actions";
import { AttachmentPicker, type Attachment } from "@/components/attachment-picker";
import type { Place } from "@/components/location-map";
import { clearIssueDraft, issueDraftStorageKey } from "@/lib/draft-storage";
import { MAX_ISSUE_PHOTOS, MAX_ISSUE_VIDEOS } from "@/lib/constants";
import { SEVERITY_LABELS, STATUS_LABELS, type IssueStatus } from "@/lib/issue-rules";

const LocationMap = dynamic(() => import("@/components/location-map"), { ssr: false });
const levels = ["MINOR", "MODERATE", "MAJOR", "CRITICAL"] as const;

type Draft = {
  key: string;
  description: string;
  location: string;
  severity: string;
  position: Place | null;
  attachments: Attachment[];
};

type Suggestion = { id: string; title: string; status: IssueStatus; postedAt: string; votes: number };

export function IssueComposer({ actorId, communityId, communityName, initialKey, edit, retryDraft }: {
  actorId: string;
  communityId: string;
  communityName: string;
  initialKey: string;
  retryDraft?: boolean;
  edit?: { id: string; revision: string; description: string; location: string; position: Place | null; media: Attachment[] };
}) {
  const router = useRouter();
  const storageKey = issueDraftStorageKey(actorId, communityId);
  const [draft, setDraft] = useState<Draft>({
    key: initialKey, description: edit?.description ?? "", location: edit?.location ?? "",
    severity: "", position: edit?.position ?? null, attachments: [],
  });
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [showMap, setShowMap] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [removed, setRemoved] = useState<string[]>([]);
  const [ready, setReady] = useState(Boolean(edit));
  const submitting = useRef(false);

  useEffect(() => {
    if (edit) return;
    let restored: Draft | null = null;
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) restored = JSON.parse(raw) as Draft;
    } catch { /* Draft storage can be disabled in the browser. */ }
    startTransition(() => {
      if (restored?.key && typeof restored.description === "string" && typeof restored.location === "string" && Array.isArray(restored.attachments)) {
        setDraft(restored);
      }
      setReady(true);
    });
  }, [edit, storageKey]);

  useEffect(() => {
    if (!ready || edit) return;
    try { sessionStorage.setItem(storageKey, JSON.stringify(draft)); } catch { /* Keep the open form usable. */ }
  }, [draft, edit, ready, storageKey]);

  useEffect(() => {
    if (edit || draft.description.trim().length < 12) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (submitting.current) return;
      void fetch("/api/issue-suggestions", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ communityId, description: draft.description }),
      }).then(async (response) => {
        if (!response.ok) return;
        const matches = await response.json() as Suggestion[];
        if (!controller.signal.aborted && !submitting.current) setSuggestions(matches);
      }).catch(() => {});
    }, 400);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [communityId, draft.description, edit]);

  function pick(position: Place) {
    setDraft((current) => ({ ...current, position }));
  }

  function locate() {
    setGeoError("");
    if (!navigator.geolocation) {
      setGeoError("Location access is unavailable. You can choose a point on the map.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => pick({ lat: coords.latitude, lng: coords.longitude }),
      () => setGeoError("We couldn’t get your location. Choose a point on the map or enter the location as text."),
      { timeout: 10_000 },
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || pending || uploading) return;
    submitting.current = true;
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      if (edit) {
        const response = await editIssueAction(edit.id, edit.revision, null, fields);
        if (response) setError(response.error);
        else router.push(`/communities/${communityId}/issues/${edit.id}`);
      } else {
        const result = await createIssueAction(communityId, fields);
        if ("error" in result) setError(result.error);
        else {
          clearIssueDraft(actorId, communityId);
          router.replace(`/communities/${communityId}/issues/${result.issueId}`);
          return;
        }
      }
    } catch {
      setError("The report could not be saved. Your draft is still available.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  const matches = draft.description.trim().length >= 12 ? suggestions.filter(({ id }) => !dismissed.includes(id)) : [];
  const existing = edit?.media.filter(({ id }) => !removed.includes(id)) ?? [];
  const canSubmit = ready && Boolean(draft.description.trim() && draft.location.trim() && (edit || draft.severity));
  const community = `/communities/${communityId}`;
  return (
    <div className="max-w-2xl">
      <Link className="text-link text-sm" href={edit ? `${community}/issues/${edit.id}` : community}>Back to {edit ? "issue" : "community"}</Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">{edit ? "Edit issue" : "Report an issue"}</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">Posting in {communityName}</p>
      {retryDraft && <p role="status" className="mt-3 text-sm text-[var(--accent)]">Your saved draft is ready to continue.</p>}
      <form onSubmit={submit} className="mt-6 grid gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
        <input type="hidden" name="draftKey" value={draft.key} />
        <input type="hidden" name="lat" value={draft.position?.lat ?? ""} />
        <input type="hidden" name="lng" value={draft.position?.lng ?? ""} />
        <label className="form-field">
          Description
          <textarea name="description" rows={5} maxLength={4000} required aria-required="true" value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
        </label>
        {matches.length > 0 && (
          <section className="rounded-xl border border-[var(--border)] p-4">
            <h2 className="text-sm font-semibold">Possibly the same as</h2>
            <ul className="mt-2 grid gap-2">
              {matches.map(({ id, title, status, votes, postedAt }) => (
                <li key={id} className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link className="text-link line-clamp-1 text-sm" href={`${community}/issues/${id}?draft=1`}>{title}</Link>
                    <p className="text-xs text-[var(--muted)]">{STATUS_LABELS[status]} · {votes} votes · <time dateTime={postedAt}>{new Date(postedAt).toLocaleDateString()}</time></p>
                  </div>
                  <button className="grid size-11 shrink-0 place-items-center" aria-label="Dismiss suggestion" type="button" onClick={() => setDismissed((ids) => [...ids, id])}><X size={16} aria-hidden="true" /></button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!edit && (
          <div role="radiogroup" aria-labelledby="issue-severity-label" aria-required="true">
            <p id="issue-severity-label" className="mb-2 text-sm font-semibold">Severity</p>
            <div className="flex flex-wrap gap-2">
              {levels.map((level, index) => (
                <label key={level} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm has-checked:border-[var(--accent)] has-checked:bg-[var(--canvas)]">
                  <input type="radio" name="severity" value={level} checked={draft.severity === level} onChange={() => setDraft({ ...draft, severity: level })} required /> {SEVERITY_LABELS[index]}
                </label>
              ))}
            </div>
          </div>
        )}
        <label className="form-field">Location<input name="locationText" maxLength={180} required aria-required="true" value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} /></label>
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="button button-secondary" aria-expanded={showMap} onClick={() => setShowMap((visible) => !visible)}><MapPin size={16} aria-hidden="true" />{showMap ? "Hide map" : "Pin exact location"}</button>
            {draft.position && <button className="text-link text-sm" type="button" onClick={() => setDraft({ ...draft, position: null })}>Remove pin</button>}
          </div>
          {showMap && <>
            <LocationMap position={draft.position} onPick={pick} />
            <div><button type="button" className="button button-secondary" onClick={locate}>Use my current location</button></div>
            {geoError && <p role="alert" className="text-sm text-[var(--error)]">{geoError}</p>}
          </>}
          {draft.position && <p role="status" className="text-sm text-[var(--muted)]">Pin set at {draft.position.lat.toFixed(5)}, {draft.position.lng.toFixed(5)}.</p>}
        </div>
        {removed.map((id) => <input key={id} type="hidden" name="removedUploadId" value={id} />)}
        {existing.length > 0 && <ul className="grid gap-2" aria-label="Current attachments">
          {existing.map(({ id, name }) => <li key={id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <a className="text-link" href={`/api/media/${id}`} target="_blank" rel="noreferrer">{name}</a>
            <button type="button" className="button button-secondary" disabled={uploading || pending} onClick={() => setRemoved((ids) => [...ids, id])}>Remove {name.toLowerCase()}</button>
          </li>)}
        </ul>}
        <AttachmentPicker
          context={{ communityId, issueId: edit?.id ?? null, draftKey: draft.key, purpose: "ISSUE" }}
          photoLimit={MAX_ISSUE_PHOTOS - existing.filter(({ type }) => type === "PHOTO").length}
          videoLimit={MAX_ISSUE_VIDEOS - existing.filter(({ type }) => type === "VIDEO").length}
          attachments={draft.attachments}
          onChange={(attachments) => setDraft((current) => ({ ...current, attachments }))}
          onPending={setUploading}
        />
        {error && <p role="alert" className="text-sm text-[var(--error)]">{error}</p>}
        <div><button className="button" type="submit" disabled={!canSubmit || pending || uploading}>{pending ? "Saving…" : edit ? "Save issue" : "Post issue"}</button></div>
      </form>
    </div>
  );
}
