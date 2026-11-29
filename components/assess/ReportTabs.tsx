"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { Chip, Citations, RiskChip } from "@/components/ui";
import type { RunState } from "@/lib/run-state";
import type { Answer, Facts, Finding, LogEntry, PlanItem, Report, RepoRef } from "@/lib/types";
import { uncheckedNote } from "@/lib/report-doc";
import { ExportButtons } from "./ExportButtons";

const TABS = ["Takeover assessment", "Onboarding Q&A", "Risks", "Modernization plan", "Verification log"] as const;
type Tab = (typeof TABS)[number];

export function ReportTabs({ state }: { state: RunState }) {
  const [tab, setTab] = useState<Tab>(TABS[0]);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const report = state.report;
  const repo: Pick<RepoRef, "host" | "path" | "sha"> | null = report?.repo ?? state.facts?.repo ?? null;
  const excerpts = report?.excerpts;

  const onKey = (e: KeyboardEvent, i: number) => {
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const j = (next + TABS.length) % TABS.length;
    setTab(TABS[j]);
    refs.current[j]?.focus();
  };

  const answers = state.questions
    .map((q) => ({ q, a: state.answers[q.id] }))
    .filter((x) => !x.q.id.startsWith("trace-") || x.a);
  const findings = report?.findings ?? state.findings;
  const log = report?.log ?? state.log;

  // Counts fill in during the run, so results are visible before the report is ready.
  const tabCount = (t: Tab): string | null => {
    if (t === "Onboarding Q&A") return answers.length ? `${answers.filter((x) => x.a).length}/${answers.length}` : null;
    if (t === "Risks") return findings?.length ? String(findings.length) : null;
    if (t === "Verification log") return log.length ? String(log.length) : null;
    return null;
  };

  return (
    <section aria-label="Report" className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-surface">
      {report && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 pt-4 pb-3 sm:px-6">
          <span className="text-[13px] font-semibold leading-5 text-slate">{report.partial ? "Partial report ready" : "Report ready"}</span>
          <ExportButtons report={report} />
        </div>
      )}
      <div role="tablist" aria-label="Report sections" className="flex gap-1 overflow-x-auto border-b border-line px-2 pt-2">
        {TABS.map((t, i) => (
          <button
            key={t}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            id={`tab-${i}`}
            aria-selected={tab === t}
            aria-controls={`panel-${i}`}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => setTab(t)}
            onKeyDown={(e) => onKey(e, i)}
            className={`-mb-px min-h-11 whitespace-nowrap border-b-2 px-3 text-[15px] font-semibold ${
              tab === t ? "border-signal text-ink" : "border-transparent text-slate hover:text-ink"
            }`}
          >
            {t}
            {tabCount(t) && <span className="tnum ml-1.5 rounded-full bg-paper px-1.5 py-0.5 text-[11px] font-semibold text-slate ring-1 ring-line">{tabCount(t)}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${TABS.indexOf(tab)}`} aria-labelledby={`tab-${TABS.indexOf(tab)}`} tabIndex={0} className="min-w-0 px-4 pb-6 sm:px-6">
        {tab === "Takeover assessment" && <AssessmentPanel state={state} />}
        {tab === "Onboarding Q&A" &&
          (answers.length && repo ? (
            <ul className="m-0 flex list-none flex-col gap-6 p-0">
              {answers.map(({ q, a }) => (
                <li key={q.id} className="flex flex-col gap-2 border-t border-line pt-4 first:border-0 first:pt-0">
                  <h3 className="m-0 text-[17px] font-semibold leading-[26px]">{q.question}</h3>
                  {a ? <AnswerBlock a={a} repo={repo} excerpts={excerpts} /> : <p className="m-0 text-slate">Being investigated.</p>}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Answers appear here as investigators finish.</Empty>
          ))}
        {tab === "Risks" && repo && <RisksPanel findings={findings} repo={repo} excerpts={excerpts} unchecked={(report?.facts ?? state.facts)?.unpinnedDeps} />}
        {tab === "Risks" && !repo && <Empty>The auditor starts once the repository is loaded.</Empty>}
        {tab === "Modernization plan" &&
          (report?.phases && repo ? (
            <div className="flex flex-col gap-8">
              <Phase title="Quick wins" items={report.phases.quickWins} repo={repo} excerpts={excerpts} />
              <Phase title="Next quarter" items={report.phases.nextQuarter} repo={repo} excerpts={excerpts} />
              <Phase title="Big bets" items={report.phases.bigBets} repo={repo} excerpts={excerpts} />
            </div>
          ) : (
            <Empty>{report ? "The planner didn't finish, so there is no plan in this partial report." : "The planner writes the plan once the findings are verified."}</Empty>
          ))}
        {tab === "Verification log" && <LogPanel log={log} />}
      </div>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 py-6 text-slate">{children}</p>;
}

function AnswerBlock({ a, repo, excerpts }: { a: Answer; repo: Pick<RepoRef, "host" | "path" | "sha">; excerpts?: Record<string, string> }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {a.status === "verified" ? <RiskChip level="low">Verified</RiskChip> : <RiskChip level="medium">Unverified</RiskChip>}
        <Chip>{a.confidence} confidence</Chip>
        {a.redone && <Chip>Redone after critic review</Chip>}
      </div>
      <div className="cs-prose">
        <ReactMarkdown>{a.answer}</ReactMarkdown>
      </div>
      {a.criticNote && <p className="m-0 text-[13px] leading-5 text-warning">Critic: {a.criticNote}</p>}
      <Citations repo={repo} evidence={a.evidence} excerpts={excerpts} searches={a.searches} />
    </>
  );
}

function AssessmentPanel({ state }: { state: RunState }) {
  const r = state.report;
  if (!r) {
    return <Empty>{state.error ? "The run stopped before the assessment." : "The planner writes the assessment once the crew has verified its findings."}</Empty>;
  }
  if (!r.assessment) {
    return (
      <div className="flex flex-col gap-3 py-4">
        <RiskChip level="medium">Partial report</RiskChip>
        <p className="m-0">The run stopped before the planner finished, so there is no risk rating. The answers that did finish are in Onboarding Q&amp;A.</p>
      </div>
    );
  }
  const a = r.assessment;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="font-mono text-[13px] leading-5 text-slate">
            {r.repo.path} @ {r.repo.sha.slice(0, 7)}
          </span>
          <h2 className="m-0 text-[22px] font-semibold leading-[30px]">Takeover assessment</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {r.partial && <Chip>Partial</Chip>}
          <RiskChip level={a.risk} />
        </div>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="flex flex-[1_1_200px] flex-col gap-0.5 rounded-lg bg-paper p-4">
          <span className="text-[13px] leading-5 text-slate">Effort range</span>
          <span className="text-[22px] font-semibold leading-[30px]">
            {a.effortWeeks.min}–{a.effortWeeks.max} person-weeks
          </span>
          <span className="text-[13px] leading-5 text-slate">{a.assumptions}</span>
        </div>
        <div className="flex flex-[1_1_240px] flex-col gap-0.5 rounded-lg bg-paper p-4">
          <span className="text-[13px] leading-5 text-slate">Recommendation</span>
          <span>{a.recommendation}</span>
        </div>
      </div>
      <div>
        <h3 className="mb-1 mt-0 text-[13px] font-semibold leading-5 text-slate">Top risks</h3>
        <ul className="m-0 list-none p-0">
          {a.topRisks.map((t) => (
            <li key={t.title} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line py-3">
              <span className="min-w-0 flex-[1_1_260px]">{t.title}</span>
              <RiskChip level={t.severity} />
              <Citations repo={r.repo} evidence={t.evidence} excerpts={r.excerpts} />
            </li>
          ))}
        </ul>
      </div>
      <p className="tnum m-0 border-t border-line pt-4 text-[13px] leading-5 text-slate">
        {(r.durationMs / 1000).toFixed(0)} s · {r.tokens.toLocaleString("en-US")} tokens{r.cachedTokens ? ` (${r.cachedTokens.toLocaleString("en-US")} from cache)` : ""} · {r.answers.filter((x) => x.status === "verified").length} of {r.answers.length} answers verified
      </p>
    </div>
  );
}

const USAGE: Record<string, { text: string; level: "low" | "medium" | "high" }> = {
  used: { text: "Used in code", level: "high" },
  "function-unused": { text: "Imported, function unused", level: "medium" },
  "never-imported": { text: "Never imported", level: "low" },
};

function RisksPanel({
  findings,
  repo,
  excerpts,
  unchecked,
}: {
  findings: Finding[] | null;
  repo: Pick<RepoRef, "host" | "path" | "sha">;
  excerpts?: Record<string, string>;
  unchecked?: Facts["unpinnedDeps"];
}) {
  const note = uncheckedNote(unchecked);
  const notice = note ? <p className="m-0 mt-3 rounded-lg bg-warning-tint px-3 py-2 text-[13px] leading-5 text-warning">{note}</p> : null;
  if (!findings) return <Empty>The auditor is checking dependencies against OSV.dev.</Empty>;
  if (!findings.length)
    return (
      <>
        <Empty>No known advisories for the dependencies with exact versions.</Empty>
        {notice}
      </>
    );
  return (
    <>
    {notice}
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left">
        <caption className="sr-only">Dependency advisories</caption>
        <thead>
          <tr className="text-[13px] leading-5 text-slate">
            {["Package", "Advisories", "Severity", "Fixed in", "Usage"].map((h) => (
              <th key={h} scope="col" className="border-b border-line py-2 pr-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {findings.map((f) => {
            const u = f.usage ? USAGE[f.usage] : undefined;
            return (
              <tr key={f.package} className="align-top">
                <td className="border-b border-line py-3 pr-3">
                  <span className="font-mono text-[13px]">
                    {f.package}@{f.version}
                  </span>
                  {f.versionSource === "declared" && <div className="text-[13px] leading-5 text-warning">Declared version, no lockfile</div>}
                  <div className="text-[13px] leading-5 text-slate">{f.summary}</div>
                </td>
                <td className="border-b border-line py-3 pr-3 font-mono text-[13px]">
                  {f.advisories.map((id) => (
                    <a key={id} className="cs-cite block" href={`https://osv.dev/vulnerability/${id}`} target="_blank" rel="noopener noreferrer">
                      {id}
                    </a>
                  ))}
                </td>
                <td className="border-b border-line py-3 pr-3">
                  <RiskChip level={f.severity === "critical" || f.severity === "high" ? "high" : f.severity === "moderate" ? "medium" : "low"}>
                    {f.severity === "unknown" ? "Unrated" : f.severity[0].toUpperCase() + f.severity.slice(1)}
                  </RiskChip>
                </td>
                <td className="tnum border-b border-line py-3 pr-3 font-mono text-[13px]">
                  {f.fixedIn ?? "—"}
                  {f.latest && <div className="text-slate">latest {f.latest}</div>}
                </td>
                <td className="border-b border-line py-3 pr-3">
                  {u ? <RiskChip level={u.level}>{u.text}</RiskChip> : <Chip>Not traced</Chip>}
                  {f.usageEvidence?.length ? (
                    <div className="mt-1">
                      <Citations repo={repo} evidence={f.usageEvidence} excerpts={excerpts} />
                    </div>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}

function Phase({ title, items, repo, excerpts }: { title: string; items: PlanItem[]; repo: Pick<RepoRef, "host" | "path" | "sha">; excerpts?: Record<string, string> }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="m-0 text-[22px] font-semibold leading-[30px]">{title}</h3>
      {items.length === 0 && <p className="m-0 text-slate">Nothing in this phase.</p>}
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {items.map((i) => (
          <li key={i.title} className="flex flex-col gap-2 rounded-xl border border-line bg-paper p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="m-0 text-[17px] font-semibold leading-[26px]">{i.title}</h4>
              <div className="flex gap-2">
                <Chip>Effort {i.effort}</Chip>
                <RiskChip level={i.risk} />
              </div>
            </div>
            <p className="m-0 text-slate">{i.why}</p>
            <Citations repo={repo} evidence={i.evidence} excerpts={excerpts} />
          </li>
        ))}
      </ul>
    </div>
  );
}

const LOG_LABEL: Record<LogEntry["kind"], string> = {
  redo: "Sent back",
  gap: "Gap",
  replan: "Replan",
  "plan-change": "Plan change",
  trace: "Trace",
  unverified: "Unverified",
  deadline: "Time limit",
};

function LogPanel({ log }: { log: LogEntry[] }) {
  if (!log.length) return <Empty>Every redo, gap, replan and plan change is logged here with the critic&apos;s reason.</Empty>;
  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {log.map((l, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line py-3 first:border-0">
          <span className="tnum w-12 shrink-0 font-mono text-[13px] text-slate">{(l.t / 1000).toFixed(0)}s</span>
          <span className="w-24 shrink-0 text-[13px] font-semibold leading-5">{LOG_LABEL[l.kind]}</span>
          <span className="min-w-0 flex-1">{l.detail}</span>
        </li>
      ))}
    </ol>
  );
}

export type { Report };
