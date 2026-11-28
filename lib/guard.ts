import { getStore } from "./store";
import type { Report, TimedEvent } from "./types";

/*
 * Spend guards, backed by the shared store (lib/store.ts).
 * - The report cache is keyed by repo and commit, so a repo that changes is assessed again,
 *   and the same commit is never paid for twice.
 * - Live runs are limited per IP per hour and across everyone per day.
 * Store errors fail open (the run goes ahead) so an outage can't take the demo down.
 */

const REPORT_TTL_S = 7 * 24 * 60 * 60; // a commit never changes, so this only bounds storage
const MAX_CACHED_BYTES = 900_000; // stay under Upstash's request size limit

type Cached = { report: Report; events: TimedEvent[] };

/** host/path[#branch]@sha. The branch is part of the key only when the URL names one. */
export const cacheKey = (repoPath: string, branch: string | undefined, sha: string) =>
  `codesense:report:v1:${repoPath.toLowerCase()}${branch ? `#${branch}` : ""}@${sha}`;

export async function getCached(key: string): Promise<Cached | null> {
  try {
    return await getStore().get<Cached>(key);
  } catch (err) {
    console.error("CodeSense: cache read failed", (err as Error).message);
    return null;
  }
}

/** Only complete reports are cached: a partial one would freeze a short run for that commit. */
export async function putCached(key: string, report: Report, events: TimedEvent[]) {
  if (report.partial) return;
  let value: Cached = { report, events };
  if (JSON.stringify(value).length > MAX_CACHED_BYTES) value = { report, events: [] }; // keep the report, drop the replay
  if (JSON.stringify(value).length > MAX_CACHED_BYTES) return;
  try {
    await getStore().set(key, value, REPORT_TTL_S);
  } catch (err) {
    console.error("CodeSense: cache write failed", (err as Error).message);
  }
}

/** Returns a message for the user when a live run isn't allowed, else null. Counts the run when it is. */
export async function checkLiveRunLimits(ip: string): Promise<string | null> {
  const perHour = Number(process.env.LIVE_RUNS_PER_HOUR ?? 5);
  const perDay = Number(process.env.LIVE_RUNS_PER_DAY ?? 100);
  const hour = Math.floor(Date.now() / 3_600_000);
  const day = Math.floor(Date.now() / 86_400_000);
  try {
    const store = getStore();
    const ipRuns = await store.incr(`codesense:runs:ip:${ip}:${hour}`, 3_600);
    if (ipRuns > perHour) return "You've reached the hourly limit for live runs. Try again later, or watch the recorded run.";
    const allRuns = await store.incr(`codesense:runs:day:${day}`, 86_400);
    if (allRuns > perDay) return "CodeSense has reached today's limit for live runs. Try again tomorrow, or watch the recorded run.";
    return null;
  } catch (err) {
    console.error("CodeSense: run-limit check failed", (err as Error).message);
    return null;
  }
}
