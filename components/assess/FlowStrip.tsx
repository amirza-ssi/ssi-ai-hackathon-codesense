"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { AGENT_INFO } from "@/lib/agent-info";
import type { RunState } from "@/lib/run-state";
import type { Role } from "@/lib/types";
import { fmtArgs } from "./Timeline";

/*
 * The agent flow strip: the crew diagram, live. The active agent pulses; return paths light up when used.
 * Each node is a button that opens a card saying what the agent does and what it's doing right now.
 */

const VB_W = 490;
const VB_H = 180;
const CARD_W = 300;

const NODES: { role: Role; label: string; letter: string; x: number; y: number; color: string; code?: boolean }[] = [
  { role: "prepass", label: "Prepass", letter: "P", x: 30, y: 70, color: "var(--agent-code)", code: true },
  { role: "lead", label: "Lead", letter: "L", x: 110, y: 70, color: "var(--agent-lead)" },
  { role: "auditor", label: "Auditor", letter: "A", x: 110, y: 140, color: "var(--agent-auditor)" },
  { role: "investigator", label: "Investigators", letter: "I", x: 200, y: 70, color: "var(--agent-investigators)" },
  { role: "critic", label: "Critic", letter: "C", x: 290, y: 70, color: "var(--agent-critic)" },
  { role: "planner", label: "Planner", letter: "P", x: 380, y: 70, color: "var(--agent-planner)" },
  { role: "report", label: "Report", letter: "R", x: 460, y: 70, color: "var(--agent-code)", code: true },
];
const R = 14;
const pos = (r: Role) => NODES.find((n) => n.role === r)!;

/** What an agent is doing right now, from the run's own events. */
function nowLine(state: RunState, role: Role): string {
  const cards = state.order.map((id) => state.cards[id]).filter((c) => c && c.role === role);
  const running = cards.filter((c) => c.status === "running");
  if (running.length > 1) return `Now: ${running.length} working (${running.map((c) => c.label.replace(/^Investigator /, "#")).join(", ")})`;
  if (running.length === 1) {
    const c = running[0];
    const last = c.tools[c.tools.length - 1];
    return `Now: ${c.label}${last ? `, ${fmtArgs(last.tool, last.args)}` : ", thinking"}`;
  }
  const done = cards[cards.length - 1];
  if (done) return `Last: ${done.label}${done.summary ? `: ${done.summary}` : ""}`;
  return state.events.length ? "Hasn't started yet in this run." : "Waiting for a run to start.";
}

export function FlowStrip({ state, onExplain, explainOpen }: { state: RunState; onExplain?: () => void; explainOpen?: boolean }) {
  const [open, setOpen] = useState<Role | null>(null);
  // A click pins the card; a hover only previews it, and the preview closes when the pointer leaves.
  const [pinned, setPinned] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearHover = () => clearTimeout(hoverTimer.current);
  const close = () => {
    clearHover();
    setOpen(null);
    setPinned(false);
  };
  // Mouse only: touch has no hover, and keyboard users open cards with Enter.
  const previewSoon = (role: Role) => {
    clearHover();
    hoverTimer.current = setTimeout(() => setOpen(role), 150);
  };
  const closePreviewSoon = () => {
    clearHover();
    hoverTimer.current = setTimeout(() => setOpen(null), 250);
  };
  useEffect(() => clearHover, []);
  const cardRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Partial<Record<Role, HTMLButtonElement | null>>>({});
  const baseId = useId();

  // Close on Escape (focus returns to the node) or on a click outside the card and the nodes.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        nodeRefs.current[open]?.focus();
        clearTimeout(hoverTimer.current);
        setOpen(null);
        setPinned(false);
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (cardRef.current?.contains(t)) return;
      if (Object.values(nodeRefs.current).some((b) => b?.contains(t))) return;
      clearTimeout(hoverTimer.current);
      setOpen(null);
      setPinned(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const cards = Object.values(state.cards);
  const active = new Set(cards.filter((c) => c.status === "running").map((c) => c.role));
  const seen = new Set(cards.map((c) => c.role));
  const { lit } = state;

  // Live counts: how often the Critic sent work back, and how many investigators ran.
  const handoffs = { redo: 0, gaps: 0, review: 0 };
  for (const e of state.events) {
    if (e.type !== "handoff" || e.from !== "Critic") continue;
    if (e.to === "Lead") handoffs.gaps++;
    else if (e.to === "Planner") handoffs.review++;
    else handoffs.redo++;
  }
  const withCount = (label: string, n: number) => (n ? `${label} ×${n}` : label);
  const invCards = Object.values(state.cards).filter((c) => c.role === "investigator");
  const investigators = { total: invCards.length, running: invCards.filter((c) => c.status === "running").length };

  const arc = (from: Role, to: Role, on: boolean, label: string, h: number) => {
    const a = pos(from), b = pos(to);
    const mx = (a.x + b.x) / 2;
    return (
      <g key={`${from}-${to}`}>
        <path
          d={`M ${a.x} ${a.y - R} C ${a.x} ${a.y - h}, ${b.x} ${b.y - h}, ${b.x} ${b.y - R}`}
          fill="none"
          stroke={on ? "var(--signal)" : "var(--line)"}
          strokeWidth={on ? 2 : 1.5}
          markerEnd={on ? "url(#arrow-on)" : "url(#arrow-off)"}
        />
        <text x={mx} y={a.y - h * 0.75 - 4} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4} strokeLinejoin="round" textAnchor="middle" fontSize="10" fill={on ? "var(--signal-deep)" : "var(--muted)"} fontWeight={on ? 600 : 400}>
          {label}
        </text>
      </g>
    );
  };

  const line = (from: Role, to: Role, key: string, on = false) => {
    const a = pos(from), b = pos(to);
    if (a.y === b.y) return <line key={key} x1={a.x + R} y1={a.y} x2={b.x - R - 3} y2={b.y} stroke={on ? "var(--signal)" : "var(--muted)"} strokeWidth="1.5" markerEnd={on ? "url(#arrow-on)" : "url(#arrow-mid)"} />;
    return <path key={key} d={`M ${a.x + R} ${a.y} C ${a.x + 45} ${a.y}, ${b.x - 40} ${b.y + 10}, ${b.x - R - 3} ${b.y + 4}`} fill="none" stroke={on ? "var(--signal)" : "var(--muted)"} strokeWidth="1.5" markerEnd={on ? "url(#arrow-on)" : "url(#arrow-mid)"} />;
  };

  const desc = `Prepass, then the Lead and the Auditor, Investigators, Critic, Planner and Report. ${
    active.size ? `Working now: ${[...active].map((r) => pos(r).label).join(", ")}.` : ""
  } ${lit.redo ? "The critic sent an answer back. " : ""}${lit.gaps ? "The critic sent gaps to the Lead. " : ""}${lit.review ? "The critic returned the plan to the planner." : ""}`;

  return (
    <figure className="m-0 rounded-xl border border-line bg-surface p-4">
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[13px] font-semibold leading-5 text-slate">
        <span>
          Agent flow <span className="font-normal">· select an agent</span>
        </span>
        {onExplain && (
          <button
            type="button"
            onClick={onExplain}
            aria-expanded={explainOpen}
            aria-controls="explain-panel"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[13px] font-semibold text-signal-deep hover:border-muted"
          >
            <BookOpen aria-hidden="true" size={14} strokeWidth={1.75} />
            How does this work?
          </button>
        )}
      </figcaption>
      <div className="relative">
      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="block h-auto w-full" role="img" aria-label={desc}>
        <defs>
          {[
            ["arrow-on", "var(--signal)"],
            ["arrow-off", "var(--line)"],
            ["arrow-mid", "var(--muted)"],
          ].map(([id, c]) => (
            <marker key={id} id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={c} />
            </marker>
          ))}
        </defs>
        {line("prepass", "lead", "p-l")}
        {line("lead", "investigator", "l-i")}
        {line("auditor", "investigator", "a-i", lit.trace)}
        {line("investigator", "critic", "i-c")}
        {line("critic", "planner", "c-p")}
        {line("planner", "report", "p-r")}
        {arc("critic", "investigator", lit.redo, withCount("redo", handoffs.redo), 34)}
        {arc("critic", "lead", lit.gaps, withCount("gaps", handoffs.gaps), 62)}
        {arc("critic", "planner", lit.review, withCount("plan review", handoffs.review), 34)}
        {NODES.map((n) => {
          const on = active.has(n.role);
          const used = seen.has(n.role);
          return (
            <g key={n.role} opacity={used || on ? 1 : 0.55}>
              <circle
                cx={n.x}
                cy={n.y}
                r={R}
                fill={n.code ? "var(--surface)" : n.color}
                stroke={n.color}
                strokeWidth={n.code ? 1.5 : 0}
                strokeDasharray={n.code ? "3 2" : undefined}
                className={on ? "is-active-node" : undefined}
                style={on ? { borderRadius: "9999px" } : undefined}
              />
              {on && <circle cx={n.x} cy={n.y} r={R + 4} fill="none" stroke="var(--signal)" strokeWidth="2" opacity="0.6" />}
              {open === n.role && <circle cx={n.x} cy={n.y} r={R + 7} fill="none" stroke="var(--signal-deep)" strokeWidth="2" />}
              <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="12" fontWeight="600" fill={n.code ? "var(--muted)" : "var(--on-agent)"}>
                {n.letter}
              </text>
              <text x={n.x} y={n.y + R + 16} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4} strokeLinejoin="round" textAnchor="middle" fontSize="11" fill="var(--ink)" fontWeight={on ? 600 : 400}>
                {n.label}
              </text>
              {n.role === "investigator" && investigators.total > 0 && (
                <text x={n.x} y={n.y + R + 29} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4} strokeLinejoin="round" textAnchor="middle" fontSize="9" fill="var(--slate)">
                  {investigators.running ? `${investigators.running} running · ` : ""}
                  {investigators.total - investigators.running} done
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {NODES.map((n) => {
        const info = AGENT_INFO[n.role];
        const isOpen = open === n.role;
        return (
          <button
            key={n.role}
            ref={(el) => {
              nodeRefs.current[n.role] = el;
            }}
            type="button"
            aria-label={`${info.name}: what it does`}
            aria-expanded={isOpen}
            aria-controls={isOpen ? `${baseId}-card` : undefined}
            onClick={() => {
              clearHover();
              if (isOpen && pinned) close();
              else {
                setOpen(n.role);
                setPinned(true);
              }
            }}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse" && !pinned) previewSoon(n.role);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse" && !pinned) closePreviewSoon();
            }}
            className="absolute size-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-transparent [@media(hover:hover)]:hover:bg-signal-tint/40"
            style={{ left: `${(n.x / VB_W) * 100}%`, top: `${(n.y / VB_H) * 100}%` }}
          />
        );
      })}

      {open && (() => {
        const n = pos(open);
        const info = AGENT_INFO[open];
        const status = Object.values(state.cards).some((c) => c.role === open && c.status === "running") ? "Working" : null;
        return (
          <div
            ref={cardRef}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") clearHover(); // the pointer can move into the card to use its link
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse" && !pinned) closePreviewSoon();
            }}
            id={`${baseId}-card`}
            role="dialog"
            aria-modal="false"
            aria-labelledby={`${baseId}-card-title`}
            className="absolute z-10 rounded-xl border border-line bg-surface p-4"
            style={{
              width: `min(${CARD_W}px, 100%)`,
              top: `calc(${((n.y + R + 22) / VB_H) * 100}% + 4px)`,
              left: `clamp(0px, calc(${(n.x / VB_W) * 100}% - ${CARD_W / 2}px), calc(100% - min(${CARD_W}px, 100%)))`,
            }}
          >
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold"
                style={info.code ? { background: "var(--surface)", color: "var(--muted)", border: "1.5px dashed var(--muted)" } : { background: info.color, color: "var(--on-agent)" }}
              >
                {info.letter}
              </span>
              <h3 id={`${baseId}-card-title`} className="m-0 flex-1 text-[15px] font-semibold leading-6 text-ink">
                {info.name}
              </h3>
              {status && <span className="text-[13px] font-semibold text-signal-deep">{status}</span>}
            </div>
            <p className="m-0 mt-2 text-[13px] leading-5 text-ink">{info.does}</p>
            <p className="m-0 mt-2 rounded-lg bg-paper px-3 py-2 text-[13px] leading-5 text-slate" aria-live="polite">
              {nowLine(state, open)}
            </p>
            <a
              href={`/how-it-works#${info.anchor}`}
              target="_blank"
              rel="noopener"
              className="mt-3 inline-flex min-h-8 items-center gap-1 text-[13px] font-semibold text-signal-deep no-underline hover:underline"
            >
              {open === "report" ? "How a run ends" : `How the ${info.name} ${open === "investigator" ? "work" : "works"}`}
              <ArrowUpRight aria-hidden="true" size={14} />
              <span className="sr-only">(opens in a new tab, so the run keeps going)</span>
            </a>
          </div>
        );
      })()}
      </div>
    </figure>
  );
}
