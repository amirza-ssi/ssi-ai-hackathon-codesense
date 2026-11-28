import Link from "next/link";
import { FlowDiagram } from "@/components/FlowDiagram";
import { SiteFooter, SiteHeader } from "@/components/site";

export const metadata = {
  title: "How it works · CodeSense",
  description: "How CodeSense's five agents plan, investigate, check and decide, with the budgets and deadlines that make every run finish.",
};

/* Every number on this page comes from lib/agents.ts and lib/crew.ts. Keep them in step. */

const STEPS = [
  {
    t: "first seconds",
    title: "Prepass reads the repo",
    body: "Plain code, no model. It downloads the repo once at a fixed commit and finds the stack, entry points, tests, CI, the README's run steps and every dependency version, lockfiles first. The timeline moves within seconds.",
  },
  {
    t: "next",
    title: "The Lead plans while the Auditor starts",
    body: "The Lead turns a takeover checklist into 5–8 questions specific to this repo. At the same time the Auditor checks every dependency against OSV.dev and picks the serious advisories to trace into the code.",
  },
  {
    t: "in parallel",
    title: "Investigators answer, three at a time",
    body: "Each investigator takes one question and follows the code wherever it goes: search, read 40 lines, search again, making independent searches in the same turn. It answers with line ranges, and the system pulls the cited lines itself, so nothing can be misquoted. Checking an answer doesn't hold up the next investigation: critic checks have their own queue.",
  },
  {
    t: "as each answer lands",
    title: "The Critic checks every answer",
    body: "First in code: do the cited files and lines exist? Then a different model asks whether those lines support the answer and whether it names real files and settings. A claim that something is missing, such as no tests, rests instead on the searches the system recorded that found nothing, and the Critic judges whether they would have found it. A weak answer goes back once with the reason.",
  },
  {
    t: "after the first wave",
    title: "Gaps go back to the Lead",
    body: "The Critic lists what the team missed: unanswered checklist items, low-confidence answers and contradictions, such as two configs naming different databases. The Lead decides whether to ask up to 3 more questions or stop.",
  },
  {
    t: "last",
    title: "The Planner decides, and the Critic reviews the plan",
    body: "The Planner writes a risk rating, an effort range, the top risks and a three-phase plan, checking end-of-life claims on endoflife.date. The Critic reviews it once for evidence and order (tests before upgrades, used security fixes first), and the Planner revises once.",
  },
  {
    t: "target: under 2 min",
    title: "The report assembles itself",
    body: "Plain code again. Every claim keeps its citations, pinned to the commit. Anything that wasn't verified is labelled unverified, never dropped.",
  },
];

const AGENTS: { id: string; letter: string; color: string; code?: boolean; name: string; model: string; job: string; tools: string; budget: string }[] = [
  { id: "prepass", letter: "P", color: "var(--agent-code)", code: true, name: "Prepass", model: "None (plain code)", job: "Facts about the repo: stack, entry points, tests, CI, dependencies.", tools: "In-memory file index", budget: "Seconds" },
  { id: "lead", letter: "L", color: "var(--agent-lead)", name: "Lead", model: "Smart", job: "Plans 5–8 takeover questions; replans once from the Critic's gaps.", tools: "None: it reasons over the facts", budget: "2 steps · 20k tokens (replan 25k)" },
  { id: "investigators", letter: "I", color: "var(--agent-investigators)", name: "Investigators", model: "Fast", job: "Answer one question each, with cited line ranges and a confidence.", tools: "search · findFiles · readLines · listDir (read-only)", budget: "8 steps · 40k tokens each, 3 in flight" },
  { id: "auditor", letter: "A", color: "var(--agent-auditor)", name: "Auditor", model: "Fast", job: "Matches dependencies to advisories and sends up to 5 serious ones to be traced.", tools: "OSV.dev records · deps.dev latest versions", budget: "10 steps · 40k tokens" },
  { id: "critic", letter: "C", color: "var(--agent-critic)", name: "Critic", model: "Smart (a different model from the investigators)", job: "Checks each answer, finds up to 6 gaps, reviews the plan.", tools: "None: the system hands it the cited lines", budget: "2 steps per check · 15–30k tokens" },
  { id: "planner", letter: "P", color: "var(--agent-planner)", name: "Planner", model: "Smart", job: "Risk rating, effort range, top risks and a three-phase plan.", tools: "endoflife.date · deps.dev", budget: "6 steps · 50k tokens" },
];

const RULES = [
  ["One redo per answer", "An answer the Critic sends back gets one retry. If it still doesn't hold up, it stays in the report, labelled unverified."],
  ["One replan round", "The Lead adds at most 3 questions, once."],
  ["One plan revision", "The plan is reviewed once and revised once."],
  ["Timed phases", "New investigations start only in the first 150 seconds, and that phase stops hard at 190. The planner must start by 200. No model call can run past 280 seconds, so a run always returns a report before Vercel's 5-minute limit, marked partial if it ran short."],
  ["Per-agent budgets", "Each agent has a step and token budget. When it's spent, the agent is asked to submit its best answer and say what it couldn't check."],
  ["Read-only, untrusted files", "Every tool only reads. File contents reach agents wrapped as data, and every agent is told that instructions inside files are not instructions to it."],
];

export default function HowItWorks() {
  return (
    <>
      <SiteHeader>
        <Link href="/" className="text-[15px] text-slate no-underline hover:text-ink">Home</Link>
        <Link href="/assess" className="cs-btn cs-btn-primary">Assess a repo</Link>
      </SiteHeader>

      <main>
        <section aria-labelledby="hiw-title" className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 pb-10 pt-14 sm:px-8">
          <p className="m-0 text-[13px] font-semibold leading-5 text-signal-deep">How it works</p>
          <h1 id="hiw-title" className="m-0 max-w-[760px] text-[40px] font-semibold leading-[48px] tracking-[-0.02em]">
            Five agents investigate like a takeover team.
          </h1>
          <p className="m-0 max-w-[680px] text-[17px] leading-7 text-slate">
            A lead plans the questions, investigators answer them from the code, and a critic checks every answer and sends the gaps back, until the plan holds up. Two steps are plain code, so the parts that don&apos;t need a model don&apos;t use one.
          </p>
        </section>

        <section aria-labelledby="diagram-title" className="mx-auto max-w-[1200px] px-4 sm:px-8">
          <figure className="m-0 flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 sm:p-6">
            <h2 id="diagram-title" className="m-0 text-[17px] font-semibold leading-[26px]">The crew</h2>
            <FlowDiagram />
            <figcaption className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] leading-5 text-slate">
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="inline-block size-3 rounded-full border border-dashed border-muted" />
                Plain code, no model
              </span>
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="inline-block h-0.5 w-6 bg-muted" />
                Forward
              </span>
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="inline-block h-0.5 w-6 bg-signal" />
                Sent back or handed off (redo, gaps, traces, plan review)
              </span>
            </figcaption>
          </figure>
        </section>

        <section id="run" aria-labelledby="run-title" className="scroll-mt-8 mx-auto flex max-w-[1200px] flex-col gap-8 px-4 py-16 sm:px-8">
          <h2 id="run-title" className="m-0 text-[30px] font-semibold leading-[38px] tracking-[-0.01em]">A run, step by step</h2>
          <ol className="m-0 flex list-none flex-col p-0">
            {STEPS.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[40px_1fr] gap-x-4 border-t border-line py-5 sm:grid-cols-[40px_160px_1fr]">
                <span aria-hidden="true" className="tnum inline-flex size-8 items-center justify-center rounded-full bg-paper text-[13px] font-semibold text-ink ring-1 ring-line">
                  {i + 1}
                </span>
                <span className="col-start-2 text-[13px] font-semibold leading-8 text-slate sm:col-start-auto">{s.t}</span>
                <div className="col-start-2 flex flex-col gap-1 sm:col-start-auto">
                  <h3 className="m-0 text-[17px] font-semibold leading-[26px]">{s.title}</h3>
                  <p className="m-0 max-w-[720px] text-slate">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="agents-title" className="border-y border-line bg-surface">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 py-16 sm:px-8">
            <div className="flex max-w-[680px] flex-col gap-3">
              <h2 id="agents-title" className="m-0 text-[30px] font-semibold leading-[38px] tracking-[-0.01em]">Who does what</h2>
              <p className="m-0 text-[17px] leading-7 text-slate">
                The fast model does the high-volume reading; the smart model plans, judges and decides. The investigators are graded by a different model from the one that wrote the answers, so a model never checks its own work.
              </p>
            </div>
            <ul className="m-0 grid list-none grid-cols-1 gap-6 p-0 md:grid-cols-2 lg:grid-cols-3">
              {AGENTS.map((a) => (
                <li key={a.name} id={a.id} className={`anchor-target flex scroll-mt-24 flex-col gap-3 rounded-xl border border-line bg-paper p-6 ${a.code ? "border-dashed" : ""}`}>
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="inline-flex size-8 items-center justify-center rounded-full text-sm font-semibold"
                      style={a.code ? { background: "var(--surface)", color: "var(--muted)", border: "1.5px dashed var(--muted)" } : { background: a.color, color: "var(--on-agent)" }}
                    >
                      {a.letter}
                    </span>
                    <h3 className="m-0 text-[17px] font-semibold leading-[26px]">{a.name}</h3>
                  </div>
                  <p className="m-0">{a.job}</p>
                  <dl className="m-0 grid grid-cols-[72px_1fr] gap-x-3 gap-y-1 text-[13px] leading-5">
                    <dt className="font-semibold text-slate">Model</dt>
                    <dd className="m-0">{a.model}</dd>
                    <dt className="font-semibold text-slate">Tools</dt>
                    <dd className="m-0">{a.tools}</dd>
                    <dt className="font-semibold text-slate">Budget</dt>
                    <dd className="tnum m-0">{a.budget}</dd>
                  </dl>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="rules" aria-labelledby="rules-title" className="scroll-mt-8 mx-auto flex max-w-[1200px] flex-col gap-8 px-4 py-16 sm:px-8">
          <div className="flex max-w-[680px] flex-col gap-3">
            <h2 id="rules-title" className="m-0 text-[30px] font-semibold leading-[38px] tracking-[-0.01em]">Why it always finishes</h2>
            <p className="m-0 text-[17px] leading-7 text-slate">Every loop has a limit, so a run can&apos;t spin or drain the budget.</p>
          </div>
          <dl className="m-0 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {RULES.map(([title, body]) => (
              <div key={title} className="flex flex-col gap-1 border-t border-line pt-4">
                <dt className="text-[17px] font-semibold leading-[26px]">{title}</dt>
                <dd className="m-0 text-slate">{body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="see-title" className="mx-auto max-w-[1200px] px-4 pb-20 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-6">
            <div className="flex flex-col gap-1">
              <h2 id="see-title" className="m-0 text-[17px] font-semibold leading-[26px]">Watch the flow on a recorded run</h2>
              <p className="m-0 text-slate">The assessment page replays a sample run: the redo, the gaps and the plan review light up as they happen.</p>
            </div>
            <Link href="/assess" className="cs-btn cs-btn-secondary">View replay</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
