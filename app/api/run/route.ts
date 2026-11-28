import type { NextRequest } from "next/server";
import { runCrew } from "@/lib/crew";
import { cacheKey, getCached, putCached, rateLimited } from "@/lib/guard";
import { llmConfigured } from "@/lib/llm";
import { parseRepoUrl, UserError } from "@/lib/repo";
import type { CrewEvent, TimedEvent } from "@/lib/types";

export const maxDuration = 300; // Vercel Hobby maximum; the crew stops itself at 240 s

export async function POST(req: NextRequest) {
  let repoUrl = "";
  try {
    ({ repoUrl } = (await req.json()) as { repoUrl: string });
  } catch {}

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const events: TimedEvent[] = [];
      const emit = (e: CrewEvent) => {
        const timed = { t: Date.now(), ...e } as TimedEvent;
        if (e.type !== "report") events.push(timed);
        try {
          controller.enqueue(enc.encode(JSON.stringify(timed) + "\n"));
        } catch {} // client went away; keep the run going so it can be cached
      };
      try {
        const { url } = parseRepoUrl(repoUrl);
        const key = cacheKey(url);
        const cached = getCached(key);
        if (cached) {
          // Repeat runs cost nothing: replay the cached events, then the report.
          emit({ type: "status", message: "Replaying the cached run for this repository" });
          for (const e of cached.events) controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
          emit({ type: "report", report: cached.report });
          return;
        }
        if (!llmConfigured()) throw new UserError("Live runs need LITELLM_API_KEY and LITELLM_BASE_URL on the server. The recorded run still works.");
        const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
        if (rateLimited(ip)) throw new UserError("You've reached the hourly limit for live runs. Try again later, or watch the recorded run.");
        const report = await runCrew(url, emit);
        putCached(key, report, events);
      } catch (err) {
        const status = (err as { status?: number }).status;
        const message =
          err instanceof UserError
            ? err.message
            : status === 429
              ? "The model provider is rate-limiting requests. Try again in a minute."
              : `The run stopped: ${(err as Error).message ?? String(err)}`;
        emit({ type: "error", message });
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
