export function issueDraftStorageKey(actorId: string, communityId: string) {
  return `vigilens:report-draft:${actorId}:${communityId}`;
}

export function clearIssueDraft(actorId: string, communityId: string) {
  try {
    sessionStorage.removeItem(issueDraftStorageKey(actorId, communityId));
  } catch { /* Draft persistence is optional when storage is disabled. */ }
}
