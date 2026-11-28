import { permalink } from "./permalink";
import type { Evidence, LogEntry, PlanItem, Report, SearchRecord } from "./types";

/*
 * One export-ready view of a report. The Markdown and PDF exports both render from this,
 * so they always say the same thing.
 */

export type Cite = { label: string; href: string | null };
export type Level = "low" | "medium" | "high";

export type ReportDoc = {
  fileBase: string;
  repoLabel: string;
  repoUrl: string;
  commit: string;
  commitUrl: string | null;
  generated: string;
  partial: boolean;
  stats: { minutes: string; tokens: string; cached: string | null; verified: number; answered: number; asked: number };
  assessment: null | {
    risk: Level;
    riskLabel: string;
    effort: string;
    assumptions: string;
    recommendation: string;
    topRisks: { title: string; level: Level; levelLabel: string; cites: Cite[] }[];
  };
  findings: {
    pkg: string;
    summary: string;
    declared: boolean;
    advisories: Cite[];
    severityLabel: string;
    level: Level;
    fixedIn: string;
    latest: string | null;
    usageLabel: string;
    usageLevel: Level | null;
    cites: Cite[];
  }[];
  findingsNote: string;
  uncheckedNote: string;
  phases: null | { title: string; items: { title: string; why: string; effort: string; level: Level; riskLabel: string; cites: Cite[] }[] }[];
  qa: {
    question: string;
    verified: boolean;
    confidence: string;
    redone: boolean;
    answer: string; // Markdown
    criticNote: string | null;
    cites: Cite[];
    absence: string[];
  }[];
  log: { at: string; kind: string; detail: string }[];
  disclaimer: string;
};

const RISK_LABEL: Record<Level, string> = { low: "Low risk", medium: "Medium risk", high: "High risk" };
const USAGE: Record<string, { label: string; level: Level }> = {
  used: { label: "Used in code", level: "high" },
  "function-unused": { label: "Imported, function unused", level: "medium" },
  "never-imported": { label: "Never imported", level: "low" },
};
const LOG_LABEL: Record<LogEntry["kind"], string> = {
  redo: "Sent back",
  gap: "Gap",
  replan: "Replan",
  "plan-change": "Plan change",
  trace: "Trace",
  unverified: "Unverified",
  deadline: "Time limit",
};

/** Sentence about dependencies the audit couldn't check because they're version ranges with no lockfile. */
export function uncheckedNote(u: { count: number; examples: string[] } | undefined): string {
  if (!u?.count) return "";
  const eg = u.examples.slice(0, 3).join(", ");
  return `${u.count} ${u.count === 1 ? "package wasn't" : "packages weren't"} checked: ${u.count === 1 ? "its version is a range" : "their versions are ranges"} with no lockfile, so the installed version is unknown${eg ? ` (for example ${eg})` : ""}. Add a lockfile to check ${u.count === 1 ? "it" : "them"}.`;
}

export function citeLabel(e: Evidence) {
  return `${e.path}:${e.startLine}${e.endLine !== e.startLine ? `–${e.endLine}` : ""}`;
}

export function absenceLabel(s: SearchRecord) {
  return s.kind === "files" ? `file ${s.pattern}` : `${s.pattern}${s.pathGlob ? ` in ${s.pathGlob}` : ""}`;
}

export function buildReportDoc(r: Report, now = new Date()): ReportDoc {
  const cite = (e: Evidence): Cite => ({ label: citeLabel(e), href: permalink(r.repo, e.path, e.startLine, e.endLine) });
  const cites = (ev: Evidence[]) => ev.map(cite);
  const host = r.repo.host.toLowerCase();
  const commitUrl =
    host === "github.com" || host === "codeberg.org" || host.startsWith("gitea.")
      ? `${r.repo.url}/commit/${r.repo.sha}`
      : host === "gitlab.com" || host.startsWith("gitlab.")
        ? `${r.repo.url}/-/commit/${r.repo.sha}`
        : host === "bitbucket.org"
          ? `${r.repo.url}/commits/${r.repo.sha}`
          : null;
  const a = r.assessment;
  const answered = r.answers.length;

  return {
    fileBase: `codesense-${r.repo.name}-${r.repo.sha.slice(0, 7)}`.replace(/[^\w.-]+/g, "-"),
    repoLabel: r.repo.path,
    repoUrl: r.repo.url,
    commit: r.repo.sha.slice(0, 7),
    commitUrl,
    generated: now.toISOString().slice(0, 10),
    partial: r.partial,
    stats: {
      minutes: (r.durationMs / 60_000).toFixed(1),
      tokens: r.tokens.toLocaleString("en-US"),
      cached: r.cachedTokens ? r.cachedTokens.toLocaleString("en-US") : null,
      verified: r.answers.filter((x) => x.status === "verified").length,
      answered,
      asked: r.questions.length,
    },
    assessment: a
      ? {
          risk: a.risk,
          riskLabel: RISK_LABEL[a.risk],
          effort: `${a.effortWeeks.min}–${a.effortWeeks.max} person-weeks`,
          assumptions: a.assumptions,
          recommendation: a.recommendation,
          topRisks: a.topRisks.map((t) => ({ title: t.title, level: t.severity, levelLabel: RISK_LABEL[t.severity], cites: cites(t.evidence) })),
        }
      : null,
    findings: r.findings.map((f) => {
      const level: Level = f.severity === "critical" || f.severity === "high" ? "high" : f.severity === "moderate" ? "medium" : "low";
      const usage = f.usage ? USAGE[f.usage] : undefined;
      return {
        pkg: `${f.package}@${f.version}`,
        summary: f.summary,
        declared: f.versionSource === "declared",
        advisories: f.advisories.map((id) => ({ label: id, href: `https://osv.dev/vulnerability/${encodeURIComponent(id)}` })),
        severityLabel: f.severity === "unknown" ? "Unrated" : f.severity[0].toUpperCase() + f.severity.slice(1),
        level,
        fixedIn: f.fixedIn ?? "—",
        latest: f.latest,
        usageLabel: usage?.label ?? "Not traced",
        usageLevel: usage?.level ?? null,
        cites: cites(f.usageEvidence ?? []),
      };
    }),
    findingsNote: r.findings.length
      ? ""
      : r.log.some((l) => /audit failed|OSV/i.test(l.detail))
        ? "Dependencies weren't checked: the advisory database couldn't be reached."
        : "No known advisories for the dependencies with exact versions.",
    uncheckedNote: uncheckedNote(r.facts.unpinnedDeps),
    phases: r.phases
      ? (
          [
            ["Quick wins", r.phases.quickWins],
            ["Next quarter", r.phases.nextQuarter],
            ["Big bets", r.phases.bigBets],
          ] as [string, PlanItem[]][]
        ).map(([title, items]) => ({
          title,
          items: items.map((i) => ({ title: i.title, why: i.why, effort: i.effort, level: i.risk, riskLabel: RISK_LABEL[i.risk], cites: cites(i.evidence) })),
        }))
      : null,
    qa: r.questions
      .map((q) => ({ q, ans: r.answers.find((x) => x.questionId === q.id) }))
      .filter((x) => x.ans)
      .map(({ q, ans }) => ({
        question: q.question,
        verified: ans!.status === "verified",
        confidence: ans!.confidence,
        redone: ans!.redone,
        answer: ans!.answer,
        criticNote: ans!.criticNote ?? null,
        cites: cites(ans!.evidence),
        absence: (ans!.searches ?? []).map(absenceLabel),
      })),
    log: r.log.map((l) => ({ at: `${Math.round(l.t / 1000)}s`, kind: LOG_LABEL[l.kind], detail: l.detail })),
    disclaimer: "CodeSense is a first pass that speeds engineers up, never a replacement for their review. Every claim links to the lines it rests on; check them before acting.",
  };
}
