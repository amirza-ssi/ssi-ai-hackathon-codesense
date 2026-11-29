"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui";
import { initialRunState, isRunning, runReducer } from "@/lib/run-state";
import { sampleEvents } from "@/lib/sample-run";
import type { TimedEvent } from "@/lib/types";
import { FlowStrip } from "./FlowStrip";
import { ExplainPanel } from "./ExplainPanel";
import { Timeline } from "./Timeline";
import { KeyMoments, NowPanel, RunHeader } from "./RunProgress";
import { download } from "@/lib/download";
import { ReportTabs } from "./ReportTabs";

const SPEED = 4;
const SAMPLES = [
  { label: "expressjs/cors", url: "https://github.com/expressjs/cors" },
  { label: "pallets/itsdangerous", url: "https://github.com/pallets/itsdangerous" },
  // Add your fixture repo and a small GitLab repo here once their runs are cached.
];

type Mode = { kind: "replay"; source: "featured" | "sample" } | { kind: "live"; url: string };

async function loadReplay(): Promise<{ events: TimedEvent[]; source: "featured" | "sample" }> {
  try {
    const res = await fetch("/replays/featured.ndjson", { cache: "no-store" });
    if (res.ok) {
      const events = (await res.text()).split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as TimedEvent);
      if (events.length) return { events, source: "featured" };
    }
  } catch {}
  return { events: sampleEvents(), source: "sample" };
}

export function AssessApp() {
  const params = useSearchParams();
  const router = useRouter();
  const initialRepo = params.get("repo") ?? "";
  const [state, dispatch] = useReducer(runReducer, initialRunState);
  const [mode, setMode] = useState<Mode | null>(null);
  const [url, setUrl] = useState(initialRepo);
  const stop = useRef<() => void>(() => {});
  const [explainOpen, setExplainOpen] = useState(false);
  const closeExplain = useCallback(() => setExplainOpen(false), []);
  const running = isRunning(state);

  const replay = useCallback(async () => {
    stop.current();
    dispatch({ type: "reset" });
    const { events, source } = await loadReplay();
    setMode({ kind: "replay", source });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      stop.current = () => {};
      events.forEach((e) => dispatch({ type: "event", e })); // reduced motion: show the finished run at once
      return;
    }
    let cancelled = false;
    const t0 = events[0]?.t ?? 0;
    const end = events[events.length - 1]?.t ?? t0;
    const startReal = performance.now();
    const timers = events.map((e) => setTimeout(() => !cancelled && dispatch({ type: "event", e }), (e.t - t0) / SPEED));
    const ticker = setInterval(() => {
      const virtual = t0 + (performance.now() - startReal) * SPEED;
      dispatch({ type: "tick", t: Math.min(virtual, end) });
      if (virtual >= end) clearInterval(ticker);
    }, 250);
    stop.current = () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      clearInterval(ticker);
    };
  }, []);

  const live = useCallback(
    async (repoUrl: string) => {
      stop.current();
      dispatch({ type: "reset" });
      setMode({ kind: "live", url: repoUrl });
      const ctrl = new AbortController();
      const ticker = setInterval(() => dispatch({ type: "tick", t: Date.now() }), 500);
      stop.current = () => {
        ctrl.abort();
        clearInterval(ticker);
      };
      try {
        const res = await fetch("/api/run", { method: "POST", body: JSON.stringify({ repoUrl }), signal: ctrl.signal });
        if (!res.body) throw new Error("No response stream");
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop()!;
          for (const line of lines) if (line.trim()) dispatch({ type: "event", e: JSON.parse(line) as TimedEvent });
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") dispatch({ type: "event", e: { type: "error", message: `Lost the connection to the run: ${(err as Error).message}`, t: Date.now() } });
      } finally {
        clearInterval(ticker);
      }
    },
    []
  );

  // On load: a repo in the URL starts a live run; otherwise the recorded run plays.
  // Deferred so React's dev double-mount cancels the first start instead of running twice.
  useEffect(() => {
    const id = setTimeout(() => (initialRepo ? live(initialRepo) : replay()), 0);
    return () => {
      clearTimeout(id);
      stop.current();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    router.replace(`/assess?repo=${encodeURIComponent(url.trim())}`, { scroll: false });
    live(url.trim());
  };

  const repoLabel = state.facts ? `${state.facts.repo.path} @ ${state.facts.repo.sha.slice(0, 7)}` : mode?.kind === "live" ? mode.url : "";

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-8">
      <form onSubmit={submit} aria-label="Assess a repository" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <label htmlFor="repo" className="text-[13px] font-semibold leading-5">
          Public repo URL
        </label>
        <div className="flex flex-wrap gap-3">
          <input
            id="repo"
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/owner/repo"
            className="h-11 min-w-0 flex-[1_1_320px] rounded-lg border border-muted bg-surface px-3.5 font-mono text-sm text-ink placeholder:text-muted"
          />
          <button type="submit" className="cs-btn cs-btn-primary" disabled={running && mode?.kind === "live"}>
            Run live
          </button>
          <Button onClick={() => replay()}>View replay</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] leading-5 text-slate">Try:</span>
          {SAMPLES.map((s) => (
            <button key={s.url} type="button" onClick={() => setUrl(s.url)} className="min-h-8 rounded-full border border-line bg-paper px-3 font-mono text-[13px] leading-5 text-ink hover:border-muted">
              {s.label}
            </button>
          ))}
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3" aria-live="polite">
        <div className="flex min-w-0 flex-col">
          <h1 className="m-0 text-[22px] font-semibold leading-[30px]">
            {mode?.kind === "replay" ? (mode.source === "sample" ? "Recorded sample run" : "Recorded run") : "Live run"}
          </h1>
          <p className="m-0 text-[13px] leading-5 text-slate">
            {mode?.kind === "replay" && mode.source === "sample" && "A sample run on a made-up repository, replayed at 4× speed. "}
            {mode?.kind === "replay" && mode.source === "featured" && "Replayed at 4× speed. "}
            <span className="font-mono">{repoLabel}</span>
            {state.status && running ? ` · ${state.status}` : ""}
          </p>
        </div>
        {mode?.kind === "live" && state.events.length > 0 && !running && (
          <Button onClick={() => download("featured.ndjson", state.events.map((e) => JSON.stringify(e)).join("\n") + "\n", "application/x-ndjson")}>Download events</Button>
        )}
      </div>

      {state.error && (
        <p role="alert" className="m-0 rounded-xl border border-line bg-critical-tint p-4 font-semibold text-critical">
          {state.error}
        </p>
      )}

      <RunHeader state={state} />
      <ExplainPanel open={explainOpen} onClose={closeExplain} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <FlowStrip state={state} onExplain={() => setExplainOpen((o) => !o)} explainOpen={explainOpen} />
          {running && <NowPanel state={state} />}
          {state.events.length > 0 && <KeyMoments state={state} />}
          <Timeline state={state} />
        </div>
        <div className="min-w-0">
          <ReportTabs state={state} />
        </div>
      </div>
    </div>
  );
}
