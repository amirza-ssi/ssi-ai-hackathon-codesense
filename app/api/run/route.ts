import type { NextRequest } from "next/server";
import { runCrew } from "@/lib/crew";
import { cacheKey, checkLiveRunLimits, getCached, putCached } from "@/lib/guard";
import { llmConfigured } from "@/lib/llm";
import { parseRepoUrl, resolveHead, UserError } from "@/lib/repo";
import type { CrewEvent, TimedEvent } from "@/lib/types";

export const maxDuration = 300; // Vercel Hobby maximum; no model call runs past 280 s (PHASES in lib/crew.ts)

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
        if (e.type !== "report" && e.type !== "status") events.push(timed); // saved for replay; status lines describe this request only
        try {
          controller.enqueue(enc.encode(JSON.stringify(timed) + "\n"));
        } catch {} // client went away; keep the run going so it can be cached
      };
      try {
        const { url, host, repoPath, branch } = parseRepoUrl(repoUrl);
        const where = `${host}/${repoPath}`;

        // Repeat runs on the same commit cost nothing: replay the saved run, then the report.
        emit({ type: "status", message: "Checking the latest commit" });
        const head = await resolveHead(url, branch);
        const cached = head ? await getCached(cacheKey(where, branch, head)) : null;
        if (cached) {
          emit({ type: "status", message: `Replaying the saved run for commit ${head!.slice(0, 7)}` });
          for (const e of cached.events) controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
          emit({ type: "report", report: cached.report });
          return;
        }

        if (!llmConfigured()) throw new UserError("Live runs need LITELLM_API_KEY and LITELLM_BASE_URL on the server. The recorded run still works.");
        // On Vercel, x-real-ip and x-forwarded-for are set by the platform and can't be spoofed.
        const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
        const limited = await checkLiveRunLimits(ip);
        if (limited) throw new UserError(limited);

        const report = await runCrew(url, emit);
        // Keyed by the commit the run actually read, which can differ from head if someone pushed meanwhile.
        await putCached(cacheKey(where, branch, report.repo.sha), report, events);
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
