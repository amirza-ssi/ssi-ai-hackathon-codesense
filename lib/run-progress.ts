import type { RunState } from "./run-state";
import type { Role, TimedEvent } from "./types";

/* Run-level progress derived from the event stream: which phase the crew is in, totals, and the moments worth reading. */

export const RUN_PHASES = ["Reading repo", "Planning", "Investigating", "Checking coverage", "Writing the plan", "Report"] as const;

/** Index into RUN_PHASES; RUN_PHASES.length once the report is in. */
export function phaseOf(s: RunState): number {
  if (s.report) return RUN_PHASES.length;
  const cards = Object.values(s.cards);
  if (cards.some((c) => c.role === "report")) return 5;
  if (cards.some((c) => c.role === "planner")) return 4;
  if (cards.some((c) => c.label === "Critic · coverage")) return 3;
  if (s.questions.length) return 2;
  if (s.facts) return 1;
  return 0;
}

export function runTotals(s: RunState) {
  const answers = Object.values(s.answers);
  const cards = Object.values(s.cards);
  const r = s.report;
  return {
    asked: s.questions.length,
    answered: answers.length,
    verified: answers.filter((a) => a.status === "verified").length,
    tokens: r ? r.tokens : cards.reduce((n, c) => n + c.used, 0),
    cached: r ? (r.cachedTokens ?? 0) : cards.reduce((n, c) => n + (c.cached || 0), 0),
    elapsed: r ? r.durationMs : s.t0 ? s.clock - s.t0 : 0,
  };
}

export type KeyMoment = { t: number; role: Role; text: string; sentBack?: boolean };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const firstSentence = (s: string) => s.split(/(?<=\.)\s/)[0].replace(/\.$/, "");
// Lowercase an ordinary leading word ("The cited…") but not names like "Web.config" or "OSV".
const lowerFirst = (s: string) => (/^[A-Z][a-z]+(?![\w.])/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** The few decisions that explain a run, out of the dozens of events it emits. */
export function keyMoments(events: TimedEvent[]): KeyMoment[] {
  const t0 = events[0]?.t ?? 0;
  const out: KeyMoment[] = [];
  for (const e of events) {
    const t = e.t - t0;
    if (e.type === "plan") out.push({ t, role: "lead", text: `Lead planned ${plural(e.questions.length, "question")}` });
    else if (e.type === "handoff" && e.from === "Auditor") out.push({ t, role: "auditor", text: `Auditor flagged ${e.reason}` });
    else if (e.type === "handoff" && e.from === "Critic" && e.to.startsWith("Investigator"))
      out.push({ t, role: "critic", sentBack: true, text: `Critic sent ${e.to}'s answer back: ${lowerFirst(firstSentence(e.reason))}` });
    else if (e.type === "gaps" && e.gaps.length) out.push({ t, role: "critic", sentBack: true, text: `Critic found ${plural(e.gaps.length, "gap")}: ${lowerFirst(firstSentence(e.gaps[0].detail))}` });
    else if (e.type === "replan") out.push({ t, role: "lead", text: e.questions.length ? `Lead added ${plural(e.questions.length, "question")} to close the gaps` : "Lead decided no more questions were needed" });
    else if (e.type === "plan_review" && e.verdict === "revise") out.push({ t, role: "critic", sentBack: true, text: `Critic asked the planner for ${plural(e.changes.length, "change")}` });
    else if (e.type === "plan_review") out.push({ t, role: "critic", text: "Critic approved the plan" });
    else if (e.type === "report") out.push({ t, role: "report", text: e.report.partial ? "Partial report ready" : "Report ready" });
  }
  return out;
}

export const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
