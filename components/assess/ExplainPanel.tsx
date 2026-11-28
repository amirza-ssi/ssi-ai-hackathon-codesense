"use client";

import { useEffect, useRef } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { FlowDiagram } from "@/components/FlowDiagram";
import { AGENT_INFO } from "@/lib/agent-info";
import type { Role } from "@/lib/types";

/*
 * "How does this work?" side panel on the assess page. Non-modal: the run keeps playing and stays
 * usable beside it. Escape or the close button closes it and returns focus to whatever opened it.
 */

const ORDER: Role[] = ["prepass", "lead", "investigator", "auditor", "critic", "planner", "report"];

export function ExplainPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      returnTo.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <aside
      id="explain-panel"
      role="dialog"
      aria-modal="false"
      aria-labelledby="explain-title"
      className="fixed inset-y-0 right-0 z-30 flex w-full flex-col border-l border-line bg-surface sm:w-[440px]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 id="explain-title" className="m-0 text-[17px] font-semibold leading-[26px]">
          How the crew works
        </h2>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="inline-flex size-11 items-center justify-center rounded-full text-slate hover:bg-paper">
          <X aria-hidden="true" size={18} />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
        <p className="m-0 text-[13px] leading-5 text-slate">The run keeps going while you read. Select any agent in the diagram for what it&apos;s doing right now.</p>

        <div className="rounded-xl border border-line p-2">
          <FlowDiagram />
        </div>

        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {ORDER.map((role) => {
            const a = AGENT_INFO[role];
            return (
              <li key={role} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold"
                  style={a.code ? { background: "var(--surface)", color: "var(--muted)", border: "1.5px dashed var(--muted)" } : { background: a.color, color: "var(--on-agent)" }}
                >
                  {a.letter}
                </span>
                <div className="min-w-0">
                  <h3 className="m-0 text-[15px] font-semibold leading-6 text-ink">{a.name}</h3>
                  <p className="m-0 text-[13px] leading-5 text-slate">{a.does}</p>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="rounded-xl bg-paper p-4">
          <h3 className="m-0 text-[15px] font-semibold leading-6 text-ink">Why it always finishes</h3>
          <p className="m-0 mt-1 text-[13px] leading-5 text-slate">
            One redo per answer, one replan round and one plan revision. Every agent has a budget and every phase a deadline, so no model call runs past 280 seconds and there&apos;s always a report, marked partial if the run was cut short.
          </p>
        </div>

        <a href="/how-it-works" target="_blank" rel="noopener" className="cs-btn cs-btn-secondary self-start">
          Read the full explanation
          <ArrowUpRight aria-hidden="true" size={16} />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
    </aside>
  );
}
