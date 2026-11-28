"use client";

import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { evidenceKey, permalink } from "@/lib/permalink";
import type { Evidence, RepoRef, Role, SearchRecord } from "@/lib/types";

/* React ports of the CodeSense design-system components (window.CodeSense in the design system). */

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Logo({ size = 20 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-ink">
      <span aria-hidden="true" style={{ fontSize: size * 1.1, lineHeight: 1, fontWeight: 600 }}>
        {"{"}
        <span style={{ color: "var(--signal)" }}>•</span>
        {"}"}
      </span>
      <span style={{ fontSize: size, lineHeight: 1, letterSpacing: "-0.01em" }}>
        <span style={{ fontWeight: 400 }}>Code</span>
        <span style={{ fontWeight: 600 }}>Sense</span>
      </span>
    </span>
  );
}

export function Button({ variant = "secondary", className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" }) {
  return <button type="button" {...rest} className={cx("cs-btn", `cs-btn-${variant}`, className)} />;
}

const RISK_LABEL = { low: "Low risk", medium: "Medium risk", high: "High risk" } as const;
export function RiskChip({ level, children, className }: { level: "low" | "medium" | "high"; children?: ReactNode; className?: string }) {
  return <span className={cx("cs-chip", `cs-chip-${level}`, className)}>{children ?? RISK_LABEL[level]}</span>;
}

export function Chip({ children }: { children: ReactNode }) {
  return <span className="cs-chip cs-chip-neutral">{children}</span>;
}

/** path:start–end in mono, linking to the permalink pinned to the commit. Unknown hosts show the lines inline. */
export function CitationChip({ repo, ev, excerpts }: { repo: Pick<RepoRef, "host" | "path" | "sha">; ev: Evidence; excerpts?: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  const range = ev.endLine && ev.endLine !== ev.startLine ? `${ev.startLine}–${ev.endLine}` : String(ev.startLine);
  const label = `${ev.path}:${range}`;
  const href = permalink(repo, ev.path, ev.startLine, ev.endLine);
  const text = excerpts?.[evidenceKey(ev.path, ev.startLine, ev.endLine)];
  if (href) {
    return (
      <a className="cs-cite" href={href} target="_blank" rel="noopener noreferrer" title={`Open ${label}`}>
        {label}
      </a>
    );
  }
  return (
    <span className="inline-flex flex-col">
      <button className="cs-cite" aria-expanded={open} onClick={() => setOpen((o) => !o)} title={`Show ${label}`}>
        {label}
      </button>
      {open && <pre className="cs-code">{text ?? "The cited lines weren't captured."}</pre>}
    </span>
  );
}

export function Citations({
  repo,
  evidence,
  excerpts,
  searches,
}: {
  repo: Pick<RepoRef, "host" | "path" | "sha">;
  evidence: Evidence[];
  excerpts?: Record<string, string>;
  /** Searches that found nothing: the evidence for an absence claim, recorded by the system. */
  searches?: SearchRecord[];
}) {
  const empty = searches ?? [];
  if (!evidence.length && !empty.length) return <span className="text-[13px] leading-5 text-warning font-semibold">Unverified: no lines cited</span>;
  return (
    <span className="flex flex-col gap-1">
      {evidence.length > 0 && (
        <span className="flex flex-wrap gap-x-3 gap-y-1">
          {evidence.map((e, i) => (
            <CitationChip key={`${e.path}-${e.startLine}-${i}`} repo={repo} ev={e} excerpts={excerpts} />
          ))}
        </span>
      )}
      {empty.length > 0 && (
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[13px] leading-5 text-slate">Searched, no matches:</span>
          {empty.slice(0, 4).map((s, i) => (
            <span key={i} className="font-mono text-[13px] leading-5 text-ink" title={s.kind === "files" ? "No file matches this name" : s.pathGlob ? `Searched in ${s.pathGlob}` : "Searched across the repo"}>
              {s.kind === "files" ? <span className="text-slate">file </span> : null}
              {s.pattern}
              {s.pathGlob ? <span className="text-slate"> in {s.pathGlob}</span> : null}
            </span>
          ))}
          {empty.length > 4 && <span className="text-[13px] leading-5 text-slate">+{empty.length - 4} more</span>}
        </span>
      )}
    </span>
  );
}

export const AGENTS: Record<Role, { name: string; letter: string }> = {
  prepass: { name: "Prepass", letter: "P" },
  lead: { name: "Lead", letter: "L" },
  investigator: { name: "Investigator", letter: "I" },
  auditor: { name: "Auditor", letter: "A" },
  critic: { name: "Critic", letter: "C" },
  planner: { name: "Planner", letter: "P" },
  report: { name: "Report", letter: "R" },
};

export type CardStatus = "queued" | "running" | "done" | "redo" | "failed";
const STATUS_LABEL: Record<CardStatus, string> = { queued: "Queued", running: "Working", done: "Done", redo: "Sent back", failed: "Failed" };

export function AgentCard(props: {
  role: Role;
  name: string;
  status: CardStatus;
  elapsed?: string;
  tokensUsed?: number;
  tokenBudget?: number;
  /** Input tokens read from the prompt cache. */
  tokensCached?: number;
  children?: ReactNode;
}) {
  const { role, status } = props;
  const used = props.tokensUsed ?? 0;
  const budget = props.tokenBudget ?? 0;
  const isCode = role === "prepass" || role === "report" || budget === 0;
  const pct = budget ? Math.min(100, Math.round((used / budget) * 100)) : 0;
  const meta = [props.elapsed, isCode ? "plain code, no model" : `${used.toLocaleString("en-US")} / ${budget.toLocaleString("en-US")} tokens`, !isCode && props.tokensCached ? `${props.tokensCached.toLocaleString("en-US")} cached` : ""].filter(Boolean);
  return (
    <article className={cx("cs-agent", `cs-agent-${role}`, status === "running" && "is-active")}>
      <header className="cs-agent-head">
        <span className="cs-agent-badge" aria-hidden="true">
          {AGENTS[role].letter}
        </span>
        <h3 className="cs-agent-name truncate">{props.name}</h3>
        <span className={`cs-agent-status cs-status-${status}`}>{STATUS_LABEL[status]}</span>
      </header>
      <p className="cs-agent-meta">{meta.join(" · ")}</p>
      {!isCode && (
        <div className="cs-budget" role="meter" aria-label="Tokens used" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={used}>
          <span style={{ width: `${pct}%` }} />
        </div>
      )}
      {props.children ? <div className="cs-agent-body">{props.children}</div> : null}
    </article>
  );
}
