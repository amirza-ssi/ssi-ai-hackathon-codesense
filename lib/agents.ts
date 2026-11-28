import { z } from "zod";
import { codeStep, runAgent, type Tool } from "./agent";
import { MODEL_FAST, MODEL_SMART } from "./llm";
import { excerpt, findFiles, formatSearch, listDir, rangeExists, readLines, search, type Repo } from "./repo";
import { eolLookup, latestVersion, osvBatch, osvVuln } from "./public-data";
import { factsForPrompt } from "./prepass";
import {
  AuditOutput, Coverage, InvestigatorAnswer, LeadPlan, PlannerOutput, PlanReview, Replan, TraceAnswer, Verdict,
  type Answer, type Dep, type Emit, type Evidence, type Facts, type Finding, type Gap, type PlannerOutput as PlannerOut, type Question, type SearchRecord,
} from "./types";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** deadline: when agents are asked to wrap up. hardDeadline: no model call may run past it. */
export type Ctx = { emit: Emit; deadline: number; hardDeadline: number; addTokens: (total: number, cachedRead: number) => void };

const common = (ctx: Ctx) => ({ emit: ctx.emit, deadline: ctx.deadline, hardDeadline: ctx.hardDeadline, onTokens: ctx.addTokens });

export const CHECKLIST = [
  "How do I run it locally?",
  "What are the main user flows?",
  "How does a request reach the data store?",
  "How are auth and secrets handled?",
  "How is it tested and deployed?",
  "What breaks in a framework upgrade?",
];

export function repoTools(repo: Repo, searches?: SearchRecord[]): Tool[] {
  return [
    {
      name: "listDir",
      description: "List the files and folders directly inside a folder. Use '' for the repo root.",
      schema: z.object({ path: z.string() }),
      run: async ({ path }) => listDir(repo, path),
    },
    {
      name: "search",
      description:
        "Search file contents with a case-insensitive regex. Shows the first 15 matches grouped by file, and how many there are in all. Optional pathGlob such as '*.cs' or 'src/**' to narrow it.",
      schema: z.object({ pattern: z.string(), pathGlob: z.string().optional() }),
      run: async ({ pattern, pathGlob }) => {
        const result = search(repo, pattern, pathGlob);
        searches?.push({ pattern, ...(pathGlob ? { pathGlob } : {}), hits: result.total });
        return formatSearch(result);
      },
    },
    {
      name: "findFiles",
      description: "List file paths matching a glob, such as '**/*Tests.csproj' or 'scripts/setup-db*' (a bare name matches at any depth). At most 50 paths. Use it to check whether a file exists.",
      schema: z.object({ glob: z.string() }),
      run: async ({ glob }) => {
        const paths = findFiles(repo, glob);
        searches?.push({ kind: "files", pattern: glob, hits: paths.length });
        return paths.length ? paths : "No files match.";
      },
    },
    {
      name: "readLines",
      description: "Read numbered lines of a file: 40 lines from `from` by default. Set `to` only when you need more (at most 80 lines).",
      schema: z.object({ path: z.string(), from: z.number().int(), to: z.number().int().optional() }),
      run: async ({ path, from, to }) => readLines(repo, path, from, to),
    },
  ];
}

const trimAnswer = (a: Answer) => ({
  questionId: a.questionId,
  confidence: a.confidence,
  status: a.status,
  answer: a.answer.slice(0, 1200),
  evidence: a.evidence.map((e) => `${e.path}:${e.startLine}-${e.endLine}`),
  ...(a.usage ? { usage: a.usage } : {}),
});

/* ---------- Lead (MODEL_SMART) ---------- */

export const lead = {
  plan(facts: Facts, ctx: Ctx) {
    return runAgent({
      role: "lead",
      label: "Lead",
      model: MODEL_SMART(),
      ...common(ctx),
      maxSteps: 2,
      tokenBudget: 20_000,
      tools: [],
      output: LeadPlan,
      system:
        "You lead a code takeover team. From the prepass facts, plan the investigation: 5–8 questions a team taking over this codebase must answer. " +
        "Cover the fixed checklist, adapting each question to this stack, and add up to two questions specific to this repo. " +
        "Give each a short slug id (q-...), why it matters for the takeover, and startHints: files, folders or search terms from the facts.",
      input: `Checklist:\n- ${CHECKLIST.join("\n- ")}\n\nPrepass facts:\n${factsForPrompt(facts)}`,
      summarize: (o) => `${plural(o.questions.length, "question")} planned`,
    });
  },
  replan(facts: Facts, questions: Question[], answers: Answer[], gaps: Gap[], ctx: Ctx) {
    return runAgent({
      role: "lead",
      label: "Lead · replan",
      model: MODEL_SMART(),
      ...common(ctx),
      maxSteps: 2,
      tokenBudget: 25_000,
      tools: [],
      output: Replan,
      system:
        "You lead a code takeover team. The critic has listed gaps in the investigation. Decide what to chase next: return up to 3 new, specific questions " +
        "(new ids, not reused) that would close the most important gaps, or done=true if the gaps don't matter for a takeover decision. Explain the decision in reason.",
      input: JSON.stringify({ facts: { stack: facts.stack, tests: facts.testCount, ci: facts.ci }, questions, answers: answers.map(trimAnswer), gaps }, null, 1),
      summarize: (o) => (o.done || !o.questions.length ? "No new questions: done" : `${plural(o.questions.length, "new question")}`),
    });
  },
};

/* ---------- Investigator (MODEL_FAST) ---------- */

/** The root listing for the opening message, capped: every step resends it. listDir gives the rest. */
function topLevel(repo: Repo, max = 40) {
  const all = listDir(repo, "");
  return `Top-level: ${all.slice(0, max).join(", ")}${all.length > max ? ` (+${all.length - max} more; use listDir)` : ""}`;
}

/** The investigator's opening message. */
export function investigatorInput(repo: Repo, facts: Facts, q: Question, opts: { feedback?: string; previous?: Answer } = {}) {
  return (
      `Question (${q.id}): ${q.question}\nWhy it matters: ${q.why}\nStart hints: ${q.startHints.join(", ") || "none"}\n\n` +
      `Repo: ${facts.repo.path} @ ${facts.repo.sha.slice(0, 7)}, ${facts.fileCount} files. ${topLevel(repo)}\n` +
      (facts.entryPoints.length ? `Entry points: ${facts.entryPoints.slice(0, 5).join(", ")}\n` : "") +
      (opts.feedback && opts.previous ? `\nYour previous answer was sent back by the critic.\nPrevious answer: ${opts.previous.answer}\nCritic: ${opts.feedback}\nFix this and resubmit.\n` : "") +
      `\nSubmit with questionId "${q.id}".`
  );
}


export async function investigator(repo: Repo, facts: Facts, q: Question, ctx: Ctx, opts: { label: string; trace?: boolean; feedback?: string; previous?: Answer }) {
  const schema = opts.trace ? TraceAnswer : InvestigatorAnswer;
  const searches: SearchRecord[] = [];
  const out = await runAgent({
    role: "investigator",
    label: opts.label,
    model: MODEL_FAST(),
    ...common(ctx),
    maxSteps: 8,
    tokenBudget: 40_000,
    tools: repoTools(repo, searches),
    output: schema,
    system:
      "You investigate one question about a codebase for a takeover team. Search the code, read the relevant lines, follow the code wherever it goes, then submit. " +
      "Every turn resends the whole conversation, so make independent tool calls together in one turn: two or three searches at once, or a search plus the file you already know you need. " +
      "Read 40 lines at a time unless you need more, and narrow a search that shows many matches instead of reading them all. " +
      "Be specific: name files, functions, settings and versions. Cite every claim with evidence line ranges (path, startLine, endLine) you actually read; the system pulls the lines itself, so don't quote. " +
      "To show something is absent (no tests, no CI, a script the README calls that doesn't exist), look for it in a way that would find it: findFiles for a file, search for content, across the whole repo. " +
      "The system records every findFiles and search call and its hit count, and one with 0 hits is the evidence for an absence claim. " +
      "If the code doesn't answer the question, say so plainly and set confidence to low. Keep the answer under 200 words, in Markdown." +
      (opts.trace ? " This is a dependency trace: decide whether the affected package and function are actually used, and set usage accordingly." : ""),
    input: investigatorInput(repo, facts, q, opts),
    summarize: (o) => `${o.confidence} confidence · ${plural(o.evidence.length, "citation")}`,
  });
  const empty = searches.filter((s) => s.hits === 0);
  return { ...out, questionId: q.id, searches: empty } as (z.infer<typeof TraceAnswer> | z.infer<typeof InvestigatorAnswer>) & { searches: SearchRecord[] };
}

/* ---------- Dependency auditor (MODEL_FAST) ---------- */

export async function auditor(deps: Dep[], ctx: Ctx): Promise<{ findings: Finding[]; trace: z.infer<typeof AuditOutput>["trace"] }> {
  // OSV batch runs in code (it is one cheap call); the model reads the records and decides what to trace.
  let hits: Awaited<ReturnType<typeof osvBatch>> = [];
  try {
    hits = deps.length ? await osvBatch(deps) : [];
  } catch (err) {
    codeStep(ctx.emit, "auditor", "Auditor").fail(`OSV.dev is unreachable, so dependencies weren't checked (${(err as Error).message})`);
    throw err;
  }
  if (!hits.length) {
    const s = codeStep(ctx.emit, "auditor", "Auditor");
    s.done(deps.length ? `No known advisories across ${deps.length} packages` : "No dependencies found to audit");
    return { findings: [], trace: [] };
  }
  const source = new Map(deps.map((d) => [`${d.ecosystem}|${d.name}|${d.version}`, d]));
  const out = await runAgent({
    role: "auditor",
    label: "Auditor",
    model: MODEL_FAST(),
    ...common(ctx),
    maxSteps: 10,
    tokenBudget: 40_000,
    tools: [
      { name: "osvVuln", description: "Fetch one OSV advisory: summary, severity and fixed versions.", schema: z.object({ id: z.string(), package: z.string() }), run: ({ id, package: p }) => osvVuln(id, p) },
      { name: "latestVersion", description: "Latest default version of a package on deps.dev. system: npm, PyPI, NuGet, Go, Maven or crates.io.", schema: z.object({ system: z.string(), name: z.string() }), run: ({ system, name }) => latestVersion(system, name) },
    ],
    output: AuditOutput,
    system:
      "You audit dependencies for a takeover team. OSV has matched the packages below to advisories. Read the advisories that look most serious with osvVuln (at most 8 calls), " +
      "then submit one finding per package: its advisory IDs, a one-line summary, the worst severity, the lowest fixed version and the latest version if you looked it up. " +
      "For every high or critical finding add a trace entry naming the exact function or feature an investigator should look for in the code.",
    input: JSON.stringify(hits.slice(0, 40).map((h) => ({ ...h, versionSource: source.get(`${h.ecosystem}|${h.package}|${h.version}`)?.source ?? "declared" })), null, 1),
    summarize: (o) => `${plural(o.findings.length, "package")} with advisories · ${o.trace.length} to trace`,
  });

  // Keep only advisory IDs OSV actually returned; add a trace for any serious finding the model skipped.
  const known = new Map(hits.map((h) => [h.package.toLowerCase(), h]));
  const findings: Finding[] = out.findings
    .filter((f) => known.has(f.package.toLowerCase()))
    .map((f) => {
      const h = known.get(f.package.toLowerCase())!;
      const ids = f.advisories.filter((id) => h.ids.includes(id));
      return { ...f, advisories: ids.length ? ids : h.ids, version: h.version };
    });
  const trace = out.trace.filter((t) => known.has(t.package.toLowerCase()));
  for (const f of findings) {
    if ((f.severity === "high" || f.severity === "critical") && !trace.some((t) => t.package.toLowerCase() === f.package.toLowerCase())) {
      trace.push({ package: f.package, advisoryId: f.advisories[0], whatToCheck: `is ${f.package} imported, and is the affected feature used?` });
    }
  }
  return { findings, trace: trace.slice(0, 5) };
}

/* ---------- Critic (MODEL_SMART: a different model grades the investigators) ---------- */

export const critic = {
  async checkAnswer(repo: Repo, q: Question, a: { answer: string; evidence: Evidence[]; confidence: string; searches?: SearchRecord[] }, ctx: Ctx) {
    // Code first, at no cost.
    const empty = a.searches ?? [];
    if (!a.evidence.length && !empty.length) {
      return { verdict: "redo" as const, reason: "The answer cites no lines and no search backs it. Cite the code, or for an absence claim, search for the thing across the repo." };
    }
    const bad = a.evidence.filter((e) => !rangeExists(repo, e.path, e.startLine, e.endLine));
    if (bad.length) return { verdict: "redo" as const, reason: `These citations don't exist in the repo: ${bad.map((e) => `${e.path}:${e.startLine}-${e.endLine}`).join(", ")}.` };
    const cited = a.evidence
      .slice(0, 6)
      .map((e) => `<file path="${e.path}" lines="${e.startLine}-${e.endLine}">\n${excerpt(repo, e.path, e.startLine, e.endLine, 3)}\n</file>`)
      .join("\n");
    const searched = empty
      .slice(0, 10)
      .map((s) => (s.kind === "files" ? `findFiles "${s.pattern}" -> no files` : `search "${s.pattern}"${s.pathGlob ? ` in ${s.pathGlob}` : " across the repo"} -> 0 hits`))
      .join("\n");
    return runAgent({
      role: "critic",
      label: `Critic · ${q.id}`,
      model: MODEL_SMART(),
      ...common(ctx),
      maxSteps: 2,
      tokenBudget: 15_000,
      tools: [],
      output: Verdict,
      system:
        "You are the critic on a code takeover team. Judge one answer against its evidence: the lines it cites (shown with 3 lines of context) and the searches the system recorded that found nothing. " +
        "A claim that something exists must be backed by cited lines. A claim that something is absent may rest on searches with 0 hits, but only if those searches would have found it had it existed: the right patterns, across the repo or the right folders. " +
        "Return redo if the evidence doesn't support the answer, if an absence claim rests on a narrow or wrong search, or if the answer is generic rather than naming files, functions or settings. Otherwise ok. Give a one-sentence reason.",
      input:
        `Question: ${q.question}\n\nAnswer (${a.confidence} confidence):\n${a.answer}\n\n` +
        `Cited lines:\n${cited || "(none)"}\n\nSearches that found nothing (recorded by the system):\n${searched || "(none)"}`,
      summarize: (o) => (o.verdict === "ok" ? "Answer holds up" : "Sent back"),
    });
  },

  coverage(questions: Question[], answers: Answer[], failed: string[], ctx: Ctx) {
    return runAgent({
      role: "critic",
      label: "Critic · coverage",
      model: MODEL_SMART(),
      ...common(ctx),
      maxSteps: 2,
      tokenBudget: 30_000,
      tools: [],
      output: Coverage,
      system:
        "You are the critic on a code takeover team. Find what the team missed: checklist items left unanswered or answered with low confidence, and answers that contradict each other " +
        "(for example two different database names). List at most 6 gaps, most important first. Return an empty list if coverage is good.",
      input: JSON.stringify({ checklist: CHECKLIST, questions: questions.map((q) => ({ id: q.id, question: q.question })), answers: answers.map(trimAnswer), failedQuestions: failed }, null, 1),
      summarize: (o) => (o.gaps.length ? `${plural(o.gaps.length, "gap")} sent to the Lead` : "No gaps"),
    });
  },

  async reviewPlan(repo: Repo, draft: PlannerOut, findings: Finding[], eolChecked: Set<string>, ctx: Ctx) {
    // Code checks first.
    const problems: string[] = [];
    const items = [...draft.phases.quickWins, ...draft.phases.nextQuarter, ...draft.phases.bigBets];
    const ev = [...items.flatMap((i) => i.evidence), ...draft.assessment.topRisks.flatMap((r) => r.evidence)];
    for (const e of ev) if (!repo.files.has(e.path)) problems.push(`Cited file ${e.path} doesn't exist.`);
    const ids = new Set(findings.flatMap((f) => f.advisories));
    for (const i of items) for (const id of i.advisoryIds) if (!ids.has(id)) problems.push(`"${i.title}" cites advisory ${id}, which isn't in the audit.`);
    for (const i of items) if (i.eolProduct && !eolChecked.has(i.eolProduct.toLowerCase())) problems.push(`"${i.title}" makes an end-of-life claim about ${i.eolProduct} without checking eolLookup.`);

    const review = await runAgent({
      role: "critic",
      label: "Critic · plan review",
      model: MODEL_SMART(),
      ...common(ctx),
      maxSteps: 2,
      tokenBudget: 25_000,
      tools: [],
      output: PlanReview,
      system:
        "You are the critic on a code takeover team. Review the modernization plan for evidence and sequencing: tests before framework upgrades, reachable (used) security fixes among the quick wins, " +
        "and no item that depends on a later phase. Code checks have already found the problems listed; include each as a change. Return revise with specific changes, or ok.",
      input: JSON.stringify({ codeCheckProblems: problems, findings: findings.map((f) => ({ package: f.package, severity: f.severity, usage: f.usage ?? "unknown" })), plan: draft }, null, 1),
      summarize: (o) => {
        const n = new Set([...problems, ...(o.verdict === "revise" ? o.changes : [])]).size;
        return n ? `${plural(n, "change")} requested` : "Plan holds up";
      },
    });
    // Code-check problems always force a revision, alongside whatever the model asked for.
    const changes = [...new Set([...problems, ...(review.verdict === "revise" ? review.changes : [])])];
    return { verdict: changes.length ? ("revise" as const) : ("ok" as const), changes };
  },
};

/* ---------- Planner (MODEL_SMART) ---------- */

export function planner(input: { facts: Facts; questions: Question[]; answers: Answer[]; findings: Finding[] }, eolChecked: Set<string>, ctx: Ctx, feedback?: { draft: PlannerOut; changes: string[] }) {
  return runAgent({
    role: "planner",
    label: feedback ? "Planner · revision" : "Planner",
    model: MODEL_SMART(),
    ...common(ctx),
    maxSteps: 6,
    tokenBudget: 50_000,
    tools: [
      {
        name: "eolLookup",
        description: "End-of-life status of a product's releases from endoflife.date. Product slugs such as nodejs, python, dotnet, dotnetfx, angular, django, react.",
        schema: z.object({ product: z.string() }),
        run: async ({ product }) => {
          eolChecked.add(String(product).toLowerCase());
          return eolLookup(product);
        },
      },
      { name: "latestVersion", description: "Latest default version of a package on deps.dev.", schema: z.object({ system: z.string(), name: z.string() }), run: ({ system, name }) => latestVersion(system, name) },
    ],
    output: PlannerOutput,
    system:
      "You turn a takeover team's verified findings into a decision for a manager and a plan for the team. Write calmly and specifically: numbers over adjectives, no fear words. " +
      "assessment: a risk rating (low, medium or high), an effort range in person-weeks with its assumptions (team shape), the top 3–5 risks each with evidence, and a one- or two-sentence recommendation that opens with the decision. " +
      "phases: quickWins, nextQuarter and bigBets, each item with why, evidence, effort S/M/L, risk, the advisory IDs it fixes and, if it rests on an end-of-life claim, the endoflife.date product you checked. " +
      "Use only evidence already cited in the answers or findings. Check end-of-life claims with eolLookup before making them. Put tests before framework upgrades and used security fixes first. " +
      "Treat answers marked unverified with caution and say so.",
    input:
      JSON.stringify(
        {
          repo: `${input.facts.repo.path}@${input.facts.repo.sha.slice(0, 7)}`,
          stack: input.facts.stack,
          tests: input.facts.testCount ? { count: input.facts.testCount, examples: input.facts.tests.slice(0, 5) } : "none found",
          ci: input.facts.ci.length ? input.facts.ci : "none found",
          answers: input.answers.map((a) => ({ ...trimAnswer(a), question: input.questions.find((q) => q.id === a.questionId)?.question })),
          findings: input.findings,
          dependenciesNotChecked: input.facts.unpinnedDeps.count
            ? `${input.facts.unpinnedDeps.count} packages have version ranges and no lockfile, so they weren't checked for advisories (e.g. ${input.facts.unpinnedDeps.examples.slice(0, 3).join(", ")}). Treat the dependency audit as incomplete.`
            : "none",
        },
        null,
        1
      ) + (feedback ? `\n\nYour previous draft:\n${JSON.stringify(feedback.draft)}\n\nThe critic asked for these changes:\n- ${feedback.changes.join("\n- ")}\nRevise the plan.` : ""),
    summarize: (o) => `${o.assessment.risk} risk · ${o.assessment.effortWeeks.min}–${o.assessment.effortWeeks.max} person-weeks`,
  });
}
