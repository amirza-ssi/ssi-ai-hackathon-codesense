"use client";

import { Check, ChevronRight, RotateCcw } from "lucide-react";
import { AGENT_INFO } from "@/lib/agent-info";
import { fmtElapsed, type RunState } from "@/lib/run-state";
import { keyMoments, mmss, phaseOf, RUN_PHASES, runTotals } from "@/lib/run-progress";
import type { Role } from "@/lib/types";
import { fmtArgs } from "./Timeline";

/* Live-run summaries above the timeline: where the crew is, who is working now, and the moments that matter. */

function Badge({ role, size = 20 }: { role: Role; size?: number }) {
  const a = AGENT_INFO[role];
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.5,
        ...(a.code ? { background: "var(--surface)", color: "var(--muted)", border: "1.5px dashed var(--muted)" } : { background: a.color, color: "var(--on-agent)" }),
      }}
    >
      {a.letter}
    </span>
  );
}

export function RunHeader({ state }: { state: RunState }) {
  if (!state.events.length) return null;
  const p = phaseOf(state);
  const c = runTotals(state);
  const stopped = !!state.error;
  const stats: [string, string][] = [
    ["Elapsed", mmss(c.elapsed)],
    ["Verified", `${c.verified} of ${c.asked || "–"}`],
    ["Tokens", c.tokens.toLocaleString("en-US")],
  ];
  if (c.cached) stats.push(["From cache", c.cached.toLocaleString("en-US")]);
  return (
    <section aria-label="Run progress" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl border border-line bg-surface px-4 py-3">
      <ol className="m-0 flex list-none flex-wrap items-center gap-x-1 gap-y-2 p-0">
        {RUN_PHASES.map((name, i) => {
          const done = i < p;
          const active = i === p;
          const label = active && i === 2 && c.asked ? `${name} · ${c.answered} of ${c.asked}` : i === 5 && state.report?.partial ? `${name} (partial)` : name;
          return (
            <li key={name} className="flex items-center gap-1" aria-current={active ? "step" : undefined}>
              <span
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] leading-5 ${
                  active ? (stopped ? "bg-critical-tint font-semibold text-critical" : "bg-signal-tint font-semibold text-signal-deep") : done ? "text-slate" : "text-muted"
                }`}
              >
                {done ? <Check aria-hidden="true" size={14} className="text-verified" /> : <span aria-hidden="true" className={`size-1.5 rounded-full ${active ? (stopped ? "bg-critical" : "bg-signal") : "bg-line"}`} />}
                {label}
                {active && (stopped ? " · stopped" : <span className="sr-only"> (now)</span>)}
                {done && <span className="sr-only"> (done)</span>}
              </span>
              {i < RUN_PHASES.length - 1 && <ChevronRight aria-hidden="true" size={14} className="text-muted" />}
            </li>
          );
        })}
      </ol>
      <dl className="tnum m-0 flex flex-wrap gap-x-5 gap-y-1 text-[13px] leading-5">
        {stats.map(([k, v]) => (
          <div key={k} className="flex gap-1.5">
            <dt className="text-slate">{k}</dt>
            <dd className="m-0 font-semibold text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Who is working right now and on what. Shown only while the run is going. */
export function NowPanel({ state }: { state: RunState }) {
  const running = state.order.map((id) => state.cards[id]).filter((c) => c && c.status === "running");
  return (
    <section aria-label="Working now" className="rounded-xl border border-line bg-surface p-4">
      <h2 className="m-0 mb-2 text-[13px] font-semibold leading-5 text-slate">Working now{running.length ? ` · ${running.length}` : ""}</h2>
      {running.length === 0 ? (
        <p className="m-0 text-[13px] leading-5 text-slate">{state.status ?? "Waiting for the next step."}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {running.map((c) => {
            const last = c.tools[c.tools.length - 1];
            const doing = last ? fmtArgs(last.tool, last.args) : "Thinking…";
            return (
              <li key={c.run} className={`is-active cs-agent-${c.role} flex items-center gap-3 rounded-lg bg-paper px-3 py-2`}>
                <span className="cs-agent-badge" aria-hidden="true" style={{ width: 22, height: 22, fontSize: 11 }}>
                  {AGENT_INFO[c.role].letter}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-[13px] font-semibold leading-5 text-ink">{c.label}</p>
                  <p className={`m-0 truncate text-[12px] leading-5 text-slate ${last ? "font-mono" : ""}`} title={doing}>
                    {doing}
                  </p>
                </div>
                <span className="tnum shrink-0 text-[12px] text-slate">{fmtElapsed(state.clock - c.start)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** A handful of one-line decisions (plans, send-backs, gaps, plan review) instead of every agent card. */
export function KeyMoments({ state }: { state: RunState }) {
  const items = keyMoments(state.events);
  return (
    <section aria-label="Key moments" className="rounded-xl border border-line bg-surface p-4">
      <h2 className="m-0 mb-2 text-[13px] font-semibold leading-5 text-slate">Key moments</h2>
      {!items.length ? (
        <p className="m-0 text-[13px] leading-5 text-slate">Decisions the agents make show up here as they happen.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {items.map((h, i) => (
            <li key={i} className="flex items-start gap-3 border-t border-line py-2 first:border-0 first:pt-0 last:pb-0">
              <span className="tnum w-9 shrink-0 font-mono text-[12px] leading-5 text-slate">{mmss(h.t)}</span>
              <Badge role={h.role} />
              <span className="min-w-0 text-[13px] leading-5 text-ink">
                {h.sentBack && <RotateCcw aria-hidden="true" size={13} className="mr-1 inline-block -translate-y-px text-warning" />}
                {h.text}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
