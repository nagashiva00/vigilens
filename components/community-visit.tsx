"use client";

import { useEffect } from "react";

export function CommunityVisit({ communityId }: { communityId: string }) {
  useEffect(() => {
    void fetch(`/api/communities/${encodeURIComponent(communityId)}/visit`, { method: "POST", keepalive: true }).catch(() => {});
  }, [communityId]);
  return null;
}
