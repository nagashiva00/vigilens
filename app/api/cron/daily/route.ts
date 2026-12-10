import { createHash, timingSafeEqual } from "node:crypto";
import { finalizeDissolvePoll, listDuePolls } from "@/lib/services/governance";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const headers = { "Cache-Control": "no-store" };

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected || !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${expected}`))) {
    return Response.json({ status: "unauthorized" }, { status: 401, headers });
  }

  const now = new Date();
  const stopAt = now.getTime() + 37_000;
  const polls = await listDuePolls(now, 50);
  let finalized = 0;
  let failures = 0;
  for (const poll of polls) {
    if (Date.now() >= stopAt) break;
    try {
      if (await finalizeDissolvePoll(poll.id, poll.communityId, now)) finalized++;
    } catch {
      failures++;
    }
  }
  return Response.json({ finalized, failures }, { status: failures ? 500 : 200, headers });
}
