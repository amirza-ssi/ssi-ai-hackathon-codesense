"use client";

import type { RunState } from "@/lib/run-state";
import type { Role } from "@/lib/types";

/* The agent flow strip: the crew diagram, live. The active agent pulses; return paths light up when used. */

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

export function FlowStrip({ state }: { state: RunState }) {
  const cards = Object.values(state.cards);
  const active = new Set(cards.filter((c) => c.status === "running").map((c) => c.role));
  const seen = new Set(cards.map((c) => c.role));
  const { lit } = state;

  const arc = (from: Role, to: Role, on: boolean, label: string, h: number) => {
    const a = pos(from), b = pos(to);
    const mx = (a.x + b.x) / 2;
    return (
      <g key={label}>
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
      <figcaption className="mb-2 text-[13px] font-semibold leading-5 text-slate">Agent flow</figcaption>
      <svg viewBox="0 0 490 180" className="block h-auto w-full" role="img" aria-label={desc}>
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
        {arc("critic", "investigator", lit.redo, "redo", 34)}
        {arc("critic", "lead", lit.gaps, "gaps", 62)}
        {arc("critic", "planner", lit.review, "plan review", 34)}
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
              <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="12" fontWeight="600" fill={n.code ? "var(--muted)" : "var(--on-agent)"}>
                {n.letter}
              </text>
              <text x={n.x} y={n.y + R + 16} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4} strokeLinejoin="round" textAnchor="middle" fontSize="11" fill="var(--ink)" fontWeight={on ? 600 : 400}>
                {n.label}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
