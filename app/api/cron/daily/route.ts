import { createHash, timingSafeEqual } from "node:crypto";
import { captureException } from "@sentry/nextjs";
import { logger } from "@/lib/logger";
import { finalizeDissolvePoll, listDuePolls } from "@/lib/services/governance";
import { closeElapsedResolution, listExpiredResolutions, listOverdueIssues, sendDelayAlert } from "@/lib/services/issue-lifecycle";
import { cleanExpiredUpload, expiredUploadCandidates } from "@/lib/services/uploads";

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
  const [polls, resolutions, delayed, uploads] = await Promise.all([
    listDuePolls(now, 24), listExpiredResolutions(now, 24), listOverdueIssues(now, 24), expiredUploadCandidates(now, 24),
  ]);
  const results = { finalized: 0, closed: 0, notified: 0, cleaned: 0 };
  const tasks = [
    { result: "finalized", work: polls.map(({ id, communityId }) => () => finalizeDissolvePoll(id, communityId, now)) },
    { result: "closed", work: resolutions.map(({ id }) => () => closeElapsedResolution(id)) },
    { result: "notified", work: delayed.map(({ id }) => () => sendDelayAlert(id)) },
    { result: "cleaned", work: uploads.map(({ id }) => () => cleanExpiredUpload(id)) },
  ] as const;
  let failures = 0;
  const length = Math.max(...tasks.map(({ work }) => work.length));
  for (let index = 0; index < length && Date.now() < stopAt; index++) {
    for (const { result, work } of tasks) {
      if (!work[index] || Date.now() >= stopAt) continue;
      try {
        if (await work[index]()) results[result]++;
      } catch (error) {
        failures++;
        logger.error({ context: "daily-job", task: result }, "Daily task failed");
        if (process.env.SENTRY_DSN) captureException(error);
      }
    }
  }
  logger.info({ context: "daily-job", ...results, failures }, "Daily job finished");
  return Response.json({ ...results, failures }, { status: failures ? 500 : 200, headers });
}
