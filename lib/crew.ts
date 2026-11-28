import { codeStep } from "./agent";
import { auditor, critic, investigator, lead, planner, type Ctx } from "./agents";
import { limiter } from "./limiter";
import { prepass } from "./prepass";
import { excerpt, loadRepo, type Repo } from "./repo";
import { evidenceKey } from "./permalink";
import type { Answer, Emit, Finding, LogEntry, PlannerOutput, Question, Report } from "./types";

/*
 * Time budget, in ms from the start of the run. Vercel Hobby kills the function at 300 s, so every
 * phase has a cutoff for starting work and a hard stop that in-flight model calls can't run past.
 */
const SCALE = Number(process.env.CODESENSE_TIME_SCALE ?? 1) || 1; // test hook: 0.05 squeezes a run into ~14 s

const BASE_PHASES = {
  coverageBy: 120_000, // gap check and replan only while their new questions still have time
  investigateBy: 150_000, // no new investigation or redo starts after this
  wrapInvestigation: 165_000, // investigators, the Lead and the Auditor are asked to submit
  endInvestigation: 190_000, // hard stop for every investigation-phase model call
  plannerBy: 200_000, // the planner starts by now or not at all
  reviewBy: 235_000, // the plan review and its one revision start by now or are skipped
  wrapPlanner: 250_000, // the planner is asked to submit
  hardStop: 280_000, // nothing runs past this; the rest is left for the report
};
export const PHASES = Object.fromEntries(Object.entries(BASE_PHASES).map(([k, v]) => [k, v * SCALE])) as typeof BASE_PHASES;

export async function runCrew(url: string, emit: Emit): Promise<Report> {
  const started = Date.now();
  const elapsed = () => Date.now() - started;
  let deadlineHit = false;
  let tokens = 0;
  let cachedTokens = 0;
  const addTokens = (n: number, cachedRead: number) => {
    tokens += n;
    cachedTokens += cachedRead;
  };
  const ctx: Ctx = { emit, deadline: started + PHASES.wrapInvestigation, hardDeadline: started + PHASES.endInvestigation, addTokens };
  const planCtx: Ctx = { emit, deadline: started + PHASES.wrapPlanner, hardDeadline: started + PHASES.hardStop, addTokens };
  const log: LogEntry[] = [];
  const note = (kind: LogEntry["kind"], detail: string) => log.push({ kind, detail, t: Date.now() - started });

  /* Prepass (plain code) */
  const pre = codeStep(emit, "prepass", "Prepass");
  emit({ type: "status", message: "Downloading the repository" });
  let repo: Repo;
  try {
    repo = await loadRepo(url);
  } catch (err) {
    pre.fail((err as Error).message);
    throw err;
  }
  const { facts, deps } = prepass(repo);
  emit({ type: "facts", facts });
  pre.done(`${facts.fileCount} files · ${facts.depCount} packages · ${facts.stack.length} stack facts`);

  const questions: Question[] = [];
  const answers: Answer[] = [];
  const failed: string[] = [];
  // Investigators and critic checks have separate queues, so an investigator slot frees up as
  // soon as its answer lands instead of waiting for the check: at most 3 + 2 model calls in flight.
  const investigatorQueue = limiter(3);
  const criticQueue = limiter(2);
  let investigatorN = 0;

  const investigate = async (q: Question, trace = false) => {
    const skip = () => {
      deadlineHit = true;
      failed.push(q.id);
      note("deadline", `Skipped "${q.question}": no time left to investigate it.`);
      return null;
    };
    if (elapsed() > PHASES.investigateBy) return skip();
    try {
      const label = `Investigator ${++investigatorN}`;
      const first = await investigatorQueue(() => (elapsed() > PHASES.investigateBy ? Promise.resolve(null) : investigator(repo, facts, q, ctx, { label, trace })));
      if (!first) return skip();
      let a = first;
      let check = await criticQueue(() => critic.checkAnswer(repo, q, first, ctx)); // as soon as it lands
      let redone = false;
      if (check.verdict === "redo" && elapsed() < PHASES.investigateBy) {
        emit({ type: "verdict", questionId: q.id, verdict: "redo", reason: check.reason });
        emit({ type: "handoff", from: "Critic", to: label, reason: check.reason });
        note("redo", `${q.id}: ${check.reason}`);
        const prev: Answer = { ...a, status: "unverified", redone: false };
        const again = await investigatorQueue(() =>
          elapsed() > PHASES.investigateBy ? Promise.resolve(null) : investigator(repo, facts, q, ctx, { label: `${label} · redo`, trace, feedback: check.reason, previous: prev })
        );
        if (again) {
          a = again;
          check = await criticQueue(() => critic.checkAnswer(repo, q, again, ctx));
          redone = true;
        }
      }
      emit({ type: "verdict", questionId: q.id, verdict: check.verdict, reason: check.reason });
      const answer: Answer = { ...a, status: check.verdict === "ok" ? "verified" : "unverified", redone, criticNote: check.verdict === "ok" ? undefined : check.reason };
      if (answer.status === "unverified") note("unverified", `${q.id} stays unverified: ${check.reason}`);
      answers.push(answer);
      emit({ type: "answer", answer });
      return answer;
    } catch (err) {
      const stopped = /hard time limit/.test((err as Error).message);
      if (stopped) deadlineHit = true;
      failed.push(q.id);
      note(stopped ? "deadline" : "unverified", stopped ? `${q.id} was stopped at the time limit before it finished.` : `${q.id} failed: ${(err as Error).message}`);
      return null;
    }
  };

  /* Auditor starts alongside the Lead; its traces join the same queue. */
  const auditDone = (async (): Promise<Finding[]> => {
    try {
      const audit = await auditor(deps, ctx);
      if (audit.trace.length) {
        emit({ type: "handoff", from: "Auditor", to: "Investigators", reason: `${audit.trace.length} advisories to trace` });
        note("trace", `Auditor sent ${audit.trace.length} advisories to the investigators.`);
      }
      const traced = await Promise.all(
        audit.trace.map((t) => {
          const q: Question = {
            id: `trace-${t.package.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
            question: `Is ${t.package} imported, and ${t.whatToCheck.replace(/^is\s/i, "is ")}`,
            why: `Advisory ${t.advisoryId} only matters if the affected code path is used.`,
            startHints: [t.package],
          };
          questions.push(q);
          return investigate(q, true).then((a) => ({ t, a }));
        })
      );
      const findings: Finding[] = audit.findings.map((f) => {
        const hit = traced.find((x) => x.t.package.toLowerCase() === f.package.toLowerCase());
        return hit?.a ? { ...f, usage: hit.a.usage ?? "unknown", usageEvidence: hit.a.evidence } : f;
      });
      emit({ type: "audit", findings });
      return findings;
    } catch (err) {
      note("unverified", `Dependency audit failed: ${(err as Error).message}`);
      return [];
    }
  })();

  /* Lead plans; investigators answer in parallel. */
  try {
    const plan = await lead.plan(facts, ctx);
    questions.push(...plan.questions);
    emit({ type: "plan", questions: plan.questions });
    await Promise.all(plan.questions.map((q) => investigate(q)));

    /* Gaps -> replan, once, while new questions still have time. */
    if (elapsed() < PHASES.coverageBy) {
      const { gaps } = await critic.coverage(questions, answers, failed, ctx);
      if (gaps.length) {
        emit({ type: "gaps", gaps });
        emit({ type: "handoff", from: "Critic", to: "Lead", reason: gaps.length === 1 ? "1 gap" : `${gaps.length} gaps` });
        for (const g of gaps) note("gap", `${g.kind}: ${g.detail}`);
        if (elapsed() < PHASES.coverageBy + 15_000 * SCALE) {
          const re = await lead.replan(facts, questions, answers, gaps, ctx);
          const fresh = re.done ? [] : re.questions.filter((q) => !questions.some((x) => x.id === q.id));
          emit({ type: "replan", done: re.done || !fresh.length, questions: fresh, reason: re.reason });
          note("replan", fresh.length ? `Lead added ${fresh.length} questions: ${re.reason}` : `Lead stopped: ${re.reason}`);
          questions.push(...fresh);
          await Promise.all(fresh.map((q) => investigate(q)));
        }
      }
    }
  } catch (err) {
    note("unverified", `Lead failed: ${(err as Error).message}`);
  }

  const findings = await auditDone;

  /* Planner, then one plan review and at most one revision. */
  let draft: PlannerOutput | null = null;
  if (elapsed() < PHASES.plannerBy) {
    const eolChecked = new Set<string>();
    try {
      draft = await planner({ facts, questions, answers, findings }, eolChecked, planCtx);
      if (elapsed() < PHASES.reviewBy) {
        const review = await critic.reviewPlan(repo, draft, findings, eolChecked, planCtx);
        emit({ type: "plan_review", verdict: review.verdict, changes: review.changes });
        if (review.verdict === "revise" && review.changes.length && elapsed() < PHASES.reviewBy) {
          emit({ type: "handoff", from: "Critic", to: "Planner", reason: review.changes.length === 1 ? "1 change" : `${review.changes.length} changes` });
          for (const c of review.changes) note("plan-change", c);
          draft = await planner({ facts, questions, answers, findings }, eolChecked, planCtx, { draft, changes: review.changes });
        }
      } else {
        deadlineHit = true;
        note("deadline", "Skipped the plan review: not enough time left. The plan is unreviewed.");
      }
    } catch (err) {
      note("unverified", `Planner failed: ${(err as Error).message}`);
    }
  } else {
    deadlineHit = true;
    note("deadline", "The run hit its time limit before the planner, so the report is partial.");
  }

  /* Report (plain code) */
  const rep = codeStep(emit, "report", "Report");
  const excerpts: Record<string, string> = {};
  const cite = (e: { path: string; startLine: number; endLine: number }) => {
    const k = evidenceKey(e.path, e.startLine, e.endLine);
    if (!(k in excerpts)) {
      const x = excerpt(repo, e.path, e.startLine, e.endLine);
      if (x) excerpts[k] = x;
    }
  };
  answers.forEach((a) => a.evidence.forEach(cite));
  findings.forEach((f) => f.usageEvidence?.forEach(cite));
  if (draft) {
    draft.assessment.topRisks.forEach((r) => r.evidence.forEach(cite));
    [...draft.phases.quickWins, ...draft.phases.nextQuarter, ...draft.phases.bigBets].forEach((i) => i.evidence.forEach(cite));
  }
  const partial = !draft || deadlineHit || failed.length > 0;
  const report: Report = {
    repo: facts.repo,
    facts,
    assessment: draft?.assessment ?? null,
    phases: draft?.phases ?? null,
    questions,
    answers,
    findings,
    log,
    excerpts,
    partial,
    durationMs: Date.now() - started,
    tokens,
    cachedTokens,
  };
  rep.done(partial ? "Partial report" : "Report ready");
  emit({ type: "report", report });
  return report;
}
