"use client";

import { useEffect } from "react";
import { recordCommunityVisit } from "@/app/(app)/actions";

export function CommunityVisit({ communityId }: { communityId: string }) {
  useEffect(() => { void recordCommunityVisit(communityId).catch(() => {}); }, [communityId]);
  return null;
}
