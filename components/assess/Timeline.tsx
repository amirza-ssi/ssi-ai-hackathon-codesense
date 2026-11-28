"use client";

import { AgentCard } from "@/components/ui";
import { fmtElapsed, type RunState } from "@/lib/run-state";

export const fmtArgs = (tool: string, args: unknown) => {
  const a = (args ?? {}) as Record<string, unknown>;
  if (tool === "search") return `search "${a.pattern}"${a.pathGlob ? ` in ${a.pathGlob}` : ""}`;
  if (tool === "readLines") return `readLines ${a.path} ${a.from}–${a.to}`;
  if (tool === "listDir") return `listDir ${a.path || "/"}`;
  if (tool === "findFiles") return `findFiles ${a.glob}`;
  return `${tool} ${Object.values(a).map(String).join(" ")}`;
};

export function Timeline({ state }: { state: RunState }) {
  const cards = state.order.map((id) => state.cards[id]).filter(Boolean);
  if (!cards.length) {
    return <p className="m-0 rounded-xl border border-dashed border-line p-4 text-slate">{state.status ?? "The timeline fills in as each agent runs."}</p>;
  }
  return (
    <ol aria-label="Agent timeline" className="m-0 flex list-none flex-col gap-3 p-0">
      {cards.map((c) => (
        <li key={c.run}>
          <AgentCard role={c.role} name={c.label} status={c.status} elapsed={fmtElapsed((c.end ?? state.clock) - c.start)} tokensUsed={c.used} tokenBudget={c.budget} tokensCached={c.cached}>
            {(c.summary || c.tools.length > 0) && (
              <>
                {c.summary && <p className={`m-0 ${c.status === "failed" ? "text-critical" : "text-ink"}`}>{c.summary}</p>}
                {c.tools.length > 0 && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-slate">
                      {c.tools.length} tool call{c.tools.length === 1 ? "" : "s"}
                    </summary>
                    <ul className="m-0 mt-1 list-none p-0 font-mono text-[12px] leading-5 text-slate">
                      {c.tools.map((t, i) => (
                        <li key={i} className="truncate" title={fmtArgs(t.tool, t.args)}>
                          {fmtArgs(t.tool, t.args)}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </AgentCard>
        </li>
      ))}
    </ol>
  );
}
