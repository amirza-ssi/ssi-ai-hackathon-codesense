import type { Report, TimedEvent } from "./types";

/*
 * Spend guards. Both are in-memory, so they hold per server instance only.
 * For production, swap them for Upstash Redis or Vercel Blob keyed by repo@sha.
 */

type Cached = { report: Report; events: TimedEvent[]; at: number };
const cache = new Map<string, Cached>();
const MAX_CACHE = 50;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export const cacheKey = (url: string) => url.toLowerCase().replace(/\.git$/, "").replace(/\/+$/, "");

export function getCached(key: string): Cached | null {
  const c = cache.get(key);
  if (!c || Date.now() - c.at > CACHE_TTL_MS) return null;
  return c;
}

export function putCached(key: string, report: Report, events: TimedEvent[]) {
  cache.set(key, { report, events, at: Date.now() });
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
}

const hits = new Map<string, number[]>();
export function rateLimited(ip: string): boolean {
  const limit = Number(process.env.LIVE_RUNS_PER_HOUR ?? 5);
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= limit) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}
