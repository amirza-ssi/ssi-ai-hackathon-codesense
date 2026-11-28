import { z } from "zod";

/* ---------- Agents ---------- */

export type Role =
  | "prepass"
  | "lead"
  | "investigator"
  | "auditor"
  | "critic"
  | "planner"
  | "report";

/* ---------- Repo + facts (plain code) ---------- */

export type RepoRef = {
  url: string; // normalized https URL, no .git
  host: string; // e.g. github.com
  path: string; // owner/repo (or group/sub/project)
  name: string; // last path segment
  sha: string;
  branch: string;
};

export type Dep = {
  ecosystem: "npm" | "PyPI" | "NuGet" | "Go" | "Maven" | "crates.io" | "RubyGems" | "Packagist";
  name: string;
  version: string;
  source: "lockfile" | "declared";
  file: string;
};

export type StackItem = { name: string; version: string; file: string };

export type Facts = {
  repo: RepoRef;
  fileCount: number;
  languages: { ext: string; files: number }[];
  stack: StackItem[];
  entryPoints: string[];
  scripts: { name: string; command: string; file: string }[];
  tests: string[]; // first 20
  testCount: number;
  ci: string[];
  docker: string[];
  readme: string | null;
  readmeRun: string | null;
  depCount: number;
  /** Manifest dependencies with version ranges and no lockfile: not sent to OSV, because the installed version is unknown. */
  unpinnedDeps: { count: number; examples: string[] };
  lockfiles: string[];
};

/* ---------- Model outputs (zod, so the loop can validate them) ---------- */

export const Evidence = z.object({
  path: z.string().describe("Repo-relative file path"),
  startLine: z.number().int().min(1),
  endLine: z.number().int().min(1),
});
export type Evidence = z.infer<typeof Evidence>;

export const Question = z.object({
  id: z.string().describe("Short slug, e.g. q-run-locally"),
  question: z.string(),
  why: z.string().describe("Why a takeover team needs this answered"),
  startHints: z.array(z.string()).describe("Files, folders or search terms to start from"),
});
export type Question = z.infer<typeof Question>;

export const LeadPlan = z.object({
  questions: z.array(Question).min(1).max(8),
});

export const Replan = z.object({
  done: z.boolean().describe("true if no further questions are worth asking"),
  questions: z.array(Question).max(3),
  reason: z.string(),
});

export const Confidence = z.enum(["high", "medium", "low"]);

export const InvestigatorAnswer = z.object({
  questionId: z.string(),
  answer: z.string().describe("Markdown. Specific: name files, functions and settings."),
  confidence: Confidence,
  evidence: z.array(Evidence).describe("Line ranges that back the answer. The system pulls the lines itself."),
});

export const Usage = z.enum(["used", "function-unused", "never-imported", "unknown"]);
export type Usage = z.infer<typeof Usage>;

export const TraceAnswer = InvestigatorAnswer.extend({
  usage: Usage.describe(
    "used: the affected code path is called. function-unused: the package is imported but the affected function is never called. never-imported: the package is not referenced in code."
  ),
});

/** A search an investigator ran, recorded by the system (not reported by the model). */
export type SearchRecord = { kind?: "files"; pattern: string; pathGlob?: string; hits: number };

export type Answer = z.infer<typeof InvestigatorAnswer> & {
  usage?: Usage;
  /** Searches that found nothing: the evidence for an absence claim. */
  searches?: SearchRecord[];
  status: "verified" | "unverified";
  redone: boolean;
  criticNote?: string;
};

export const Verdict = z.object({
  verdict: z.enum(["ok", "redo"]),
  reason: z.string(),
});

export const Gap = z.object({
  kind: z.enum(["unanswered", "low-confidence", "contradiction"]),
  detail: z.string(),
});
export const Coverage = z.object({ gaps: z.array(Gap).max(6) });
export type Gap = z.infer<typeof Gap>;

export const Severity = z.enum(["low", "moderate", "high", "critical", "unknown"]);

export const AuditFinding = z.object({
  package: z.string(),
  ecosystem: z.string(),
  version: z.string(),
  versionSource: z.enum(["lockfile", "declared"]),
  advisories: z.array(z.string()),
  summary: z.string(),
  severity: Severity,
  fixedIn: z.string().nullable(),
  latest: z.string().nullable(),
});
export const AuditTrace = z.object({
  package: z.string(),
  advisoryId: z.string(),
  whatToCheck: z.string().describe("The function or feature to look for, e.g. 'is _.template called anywhere?'"),
});
export const AuditOutput = z.object({
  findings: z.array(AuditFinding),
  trace: z.array(AuditTrace),
});
export type AuditOutput = z.infer<typeof AuditOutput>;
export type Finding = z.infer<typeof AuditFinding> & {
  usage?: Usage;
  usageEvidence?: Evidence[];
};

export const RiskLevel = z.enum(["low", "medium", "high"]);
export type RiskLevel = z.infer<typeof RiskLevel>;

export const PlanItem = z.object({
  title: z.string(),
  why: z.string(),
  effort: z.enum(["S", "M", "L"]),
  risk: RiskLevel,
  evidence: z.array(Evidence),
  advisoryIds: z.array(z.string()).describe("Advisory IDs this item fixes, if any"),
  eolProduct: z
    .string()
    .nullable()
    .describe("endoflife.date product slug if this item rests on an end-of-life claim, else null"),
});
export type PlanItem = z.infer<typeof PlanItem>;

export const PlannerOutput = z.object({
  assessment: z.object({
    risk: RiskLevel,
    effortWeeks: z.object({ min: z.number(), max: z.number() }),
    assumptions: z.string(),
    topRisks: z
      .array(
        z.object({
          title: z.string(),
          severity: RiskLevel,
          evidence: z.array(Evidence),
        })
      )
      .min(1)
      .max(5),
    recommendation: z.string(),
  }),
  phases: z.object({
    quickWins: z.array(PlanItem),
    nextQuarter: z.array(PlanItem),
    bigBets: z.array(PlanItem),
  }),
});
export type PlannerOutput = z.infer<typeof PlannerOutput>;

export const PlanReview = z.object({
  verdict: z.enum(["ok", "revise"]),
  changes: z.array(z.string()).describe("Each a specific change the planner must make"),
});

/* ---------- Report ---------- */

export type LogEntry = {
  kind: "redo" | "gap" | "replan" | "plan-change" | "trace" | "unverified" | "deadline";
  detail: string;
  t: number;
};

export type Report = {
  repo: RepoRef;
  facts: Facts;
  assessment: PlannerOutput["assessment"] | null;
  phases: PlannerOutput["phases"] | null;
  questions: Question[];
  answers: Answer[];
  findings: Finding[];
  log: LogEntry[];
  excerpts: Record<string, string>; // "path:a-b" -> numbered lines
  partial: boolean;
  durationMs: number;
  tokens: number;
  /** Input tokens served from the prompt cache across the run. */
  cachedTokens?: number;
};

/* ---------- Stream events ---------- */

export type CrewEvent =
  | { type: "status"; message: string }
  | { type: "facts"; facts: Facts }
  | { type: "agent_start"; run: string; role: Role; label: string; budget: number }
  | { type: "tool_call"; run: string; tool: string; args: unknown }
  | { type: "usage"; run: string; used: number; budget: number; cached?: number }
  | { type: "agent_done"; run: string; summary: string }
  | { type: "agent_error"; run: string; message: string }
  | { type: "plan"; questions: Question[] }
  | { type: "answer"; answer: Answer }
  | { type: "verdict"; questionId: string; verdict: "ok" | "redo"; reason: string }
  | { type: "handoff"; from: string; to: string; reason: string }
  | { type: "gaps"; gaps: Gap[] }
  | { type: "replan"; done: boolean; questions: Question[]; reason: string }
  | { type: "audit"; findings: Finding[] }
  | { type: "plan_review"; verdict: "ok" | "revise"; changes: string[] }
  | { type: "report"; report: Report }
  | { type: "error"; message: string };

export type TimedEvent = CrewEvent & { t: number };
export type Emit = (e: CrewEvent) => void;
