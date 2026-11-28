import type { CardStatus } from "@/components/ui";
import type { Answer, Facts, Finding, Gap, LogEntry, Question, Report, Role, TimedEvent } from "./types";

/* Timeline state, built with a reducer over the stream events (live or replayed). */

export type RunCard = {
  run: string;
  role: Role;
  label: string;
  status: CardStatus;
  start: number;
  end?: number;
  used: number;
  budget: number;
  cached: number;
  tools: { tool: string; args: unknown }[];
  summary?: string;
};

export type RunState = {
  t0: number | null;
  clock: number;
  cards: Record<string, RunCard>;
  order: string[];
  facts: Facts | null;
  questions: Question[];
  answers: Record<string, Answer>;
  findings: Finding[] | null;
  gaps: Gap[];
  log: LogEntry[];
  lit: { redo: boolean; gaps: boolean; review: boolean; trace: boolean };
  report: Report | null;
  status: string | null;
  error: string | null;
  events: TimedEvent[];
};

export const initialRunState: RunState = {
  t0: null,
  clock: 0,
  cards: {},
  order: [],
  facts: null,
  questions: [],
  answers: {},
  findings: null,
  gaps: [],
  log: [],
  lit: { redo: false, gaps: false, review: false, trace: false },
  report: null,
  status: null,
  error: null,
  events: [],
};

export type RunAction = { type: "event"; e: TimedEvent } | { type: "reset" } | { type: "tick"; t: number };

export function runReducer(s: RunState, a: RunAction): RunState {
  if (a.type === "reset") return initialRunState;
  if (a.type === "tick") return { ...s, clock: Math.max(s.clock, a.t) };
  const e = a.e;
  const t0 = s.t0 ?? e.t;
  const n: RunState = { ...s, t0, clock: Math.max(s.clock, e.t), events: [...s.events, e] };
  const rel = e.t - t0;
  const card = (run: string, patch: Partial<RunCard>) => {
    if (!n.cards[run]) return;
    n.cards = { ...n.cards, [run]: { ...n.cards[run], ...patch } };
  };
  const log = (kind: LogEntry["kind"], detail: string) => (n.log = [...n.log, { kind, detail, t: rel }]);

  switch (e.type) {
    case "status":
      n.status = e.message;
      break;
    case "facts":
      n.facts = e.facts;
      n.status = null;
      break;
    case "agent_start":
      n.cards = { ...n.cards, [e.run]: { run: e.run, role: e.role, label: e.label, status: "running", start: e.t, used: 0, budget: e.budget, cached: 0, tools: [] } };
      n.order = [...n.order, e.run];
      break;
    case "tool_call":
      card(e.run, { tools: [...(n.cards[e.run]?.tools ?? []), { tool: e.tool, args: e.args }] });
      break;
    case "usage":
      card(e.run, { used: e.used, budget: e.budget, cached: e.cached ?? 0 });
      break;
    case "agent_done":
      card(e.run, { status: n.cards[e.run]?.status === "redo" ? "redo" : "done", end: e.t, summary: e.summary });
      break;
    case "agent_error":
      card(e.run, { status: "failed", end: e.t, summary: e.message });
      break;
    case "plan":
      n.questions = [...n.questions, ...e.questions.filter((q) => !n.questions.some((x) => x.id === q.id))];
      break;
    case "answer":
      n.answers = { ...n.answers, [e.answer.questionId]: e.answer };
      if (!n.questions.some((q) => q.id === e.answer.questionId) && e.answer.questionId.startsWith("trace-")) {
        n.questions = [...n.questions, { id: e.answer.questionId, question: `Dependency trace: ${e.answer.questionId.slice(6)}`, why: "", startHints: [] }];
      }
      break;
    case "handoff": {
      if (e.from === "Critic" && e.to === "Lead") n.lit = { ...n.lit, gaps: true };
      else if (e.from === "Critic" && e.to === "Planner") n.lit = { ...n.lit, review: true };
      else if (e.from === "Critic") {
        n.lit = { ...n.lit, redo: true };
        const target = Object.values(n.cards).find((c) => c.label === e.to);
        if (target) card(target.run, { status: "redo" });
        log("redo", `${e.to}: ${e.reason}`);
      } else if (e.from === "Auditor") {
        n.lit = { ...n.lit, trace: true };
        log("trace", `Auditor sent ${e.reason} to the investigators.`);
      }
      break;
    }
    case "gaps":
      n.gaps = e.gaps;
      for (const g of e.gaps) log("gap", `${g.kind}: ${g.detail}`);
      break;
    case "replan":
      n.questions = [...n.questions, ...e.questions.filter((q) => !n.questions.some((x) => x.id === q.id))];
      log("replan", e.questions.length ? `Lead added ${e.questions.length} questions: ${e.reason}` : `Lead stopped: ${e.reason}`);
      break;
    case "audit":
      n.findings = e.findings;
      break;
    case "plan_review":
      if (e.verdict === "revise") for (const c of e.changes) log("plan-change", c);
      break;
    case "report":
      n.report = e.report;
      n.status = null;
      break;
    case "error":
      n.error = e.message;
      n.status = null;
      for (const c of Object.values(n.cards)) if (c.status === "running") card(c.run, { status: "failed", end: e.t });
      break;
    case "verdict":
      break;
  }
  return n;
}

export const isRunning = (s: RunState) => s.events.length > 0 && !s.report && !s.error;

export function fmtElapsed(ms: number) {
  const sec = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, "0")}s`;
}
