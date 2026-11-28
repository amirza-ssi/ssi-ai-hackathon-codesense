import Link from "next/link";
import { FileText, CircleCheck, Crosshair, SearchX, CirclePlay } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site";
import { RiskChip } from "@/components/ui";
import { PROOF } from "@/lib/proof";

/* Landing page, built from the "CodeSense landing page" design. */

const SampleCite = ({ children }: { children: string }) => <span className="cs-cite cursor-default">{children}</span>;

function RepoForm({ id, placeholder, dark, primary }: { id: string; placeholder: string; dark?: boolean; primary?: boolean }) {
  return (
    <form action="/assess" method="get" aria-label="Assess a repository" className="flex max-w-[560px] flex-col gap-2">
      <label htmlFor={id} className="text-[13px] font-semibold leading-5 text-ink">
        Public repo URL
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id={id}
          name="repo"
          type="url"
          required
          placeholder={placeholder}
          className="h-11 min-w-0 flex-[1_1_260px] rounded-lg border border-muted bg-surface px-3.5 font-mono text-sm text-ink placeholder:text-muted"
        />
        <button type="submit" className={`cs-btn ${primary ? "cs-btn-primary" : "cs-btn-secondary"}`}>
          Assess repo
        </button>
      </div>
      {!dark && (
        <p className="m-0 text-[13px] leading-5 text-slate">
          Public repos on GitHub, GitLab, Bitbucket or any HTTPS git host. A first pass that speeds engineers up, never a replacement for their review.
        </p>
      )}
    </form>
  );
}

const WHY = [
  { Icon: FileText, title: "Cited, not summarized", body: "Every claim links to exact lines at a fixed commit, so a reviewer can check it in one click." },
  { Icon: CircleCheck, title: "Checked, not one-shot", body: "A critic agent rejects weak answers, finds gaps and challenges the plan before anyone sees it." },
  { Icon: Crosshair, title: "Risk in context", body: "A flagged package is traced into the code, so the report says whether it's used, not just that it exists." },
  { Icon: SearchX, title: "Proves what's missing, too", body: "\u201cNo tests\u201d or \u201cthe setup script doesn't exist\u201d comes with the searches that found nothing, so absence is checked like everything else." },
];

const STEPS = [
  { anchor: "lead", letter: "L", color: "var(--agent-lead)", title: "1. Lead", body: "Plans the questions a takeover team would ask, and decides when the work is done." },
  { anchor: "investigators", letter: "I", color: "var(--agent-investigators)", title: "2. Investigators", body: "Answer one question each, in parallel, searching the code and citing the lines." },
  { anchor: "auditor", letter: "A", color: "var(--agent-auditor)", title: "3. Auditor", body: "Checks dependencies against public advisories, then asks an investigator whether each one is used." },
  { anchor: "critic", letter: "C", color: "var(--agent-critic)", title: "4. Critic", body: "Rejects answers the cited lines don't support, finds gaps and challenges the plan." },
  { anchor: "planner", letter: "P", color: "var(--agent-planner)", title: "5. Planner", body: "Turns verified findings into a risk rating, an effort range and a phased plan." },
];

const WHO = [
  { who: "Presales", title: "Price takeover bids on evidence.", body: "An effort range with its assumptions, and the top risks to price in before the proposal goes out." },
  { who: "Delivery", title: "Plan the first sprint before day one.", body: "Quick wins, sequencing, and the risks to raise with the client in the first meeting." },
  { who: "Engineering", title: "Onboard new joiners faster.", body: "How to run it, the main flows, and where auth and data live, each answer linked to its lines." },
  { who: "Business development", title: "Open the conversation with a free health check.", body: "A shareable report for a prospect, and a clear view of what a takeover would involve." },
];

const VALUE = [
  { title: "Win bids on evidence", body: "Presales prices maintenance and modernization deals on a cited risk rating and effort range, not a guess." },
  { title: "Start delivery with a plan", body: "The team arrives knowing the quick wins, the order to work in and the risks to raise on day one." },
  { title: "Fewer surprises after signing", body: "Hidden risks, such as secrets in config or a vulnerable package the code actually calls, surface before the contract does." },
];

const TEAM_NOT_SCRIPT = [
  { title: "It decides what to chase", body: "The Lead reads the critic's gaps and plans new questions. Nothing about the investigation is hard-coded." },
  { title: "It never grades its own work", body: "A different model checks every answer against the lines it cites, and sends weak ones back." },
  { title: "It always finishes", body: "Every agent has a budget and every phase a deadline, so there's always a report, labelled partial if it ran short." },
];

function Stat({ value, label }: { value: string | null; label: string }) {
  return (
    <div className="flex min-w-0 flex-[1_1_180px] flex-col gap-1">
      {value ? (
        <span className="tnum text-[30px] font-semibold leading-[38px] tracking-[-0.01em] text-ink">{value}</span>
      ) : (
        <span className="inline-flex self-start rounded-full border border-dashed border-muted px-3 py-0.5 text-[13px] font-semibold leading-5 text-slate">Measuring</span>
      )}
      <span className="text-slate">{label}</span>
    </div>
  );
}

export default function Home() {
  return (
    <>
      <SiteHeader>
        <Link href="/how-it-works" className="text-[15px] text-slate no-underline hover:text-ink">How it works</Link>
        <a href="#get" className="text-[15px] text-slate no-underline hover:text-ink">What you get</a>
        <a href="#who" className="text-[15px] text-slate no-underline hover:text-ink">Who it&apos;s for</a>
        <Link href="/assess" className="cs-btn cs-btn-secondary">Assess a repo</Link>
      </SiteHeader>

      <main id="top">
        <section aria-labelledby="hero-title" className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-14 px-4 pb-20 pt-18 sm:px-8">
          <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-6">
            <p className="m-0 flex items-center gap-2 text-[13px] font-semibold leading-5 text-signal-deep">
              <span aria-hidden="true" className="size-2 rounded-full bg-signal" />
              The takeover assessment for any codebase · SSI Agentic AI Hackathon
            </p>
            <h1 id="hero-title" className="m-0 max-w-[560px] text-[40px] font-semibold leading-[48px] tracking-[-0.02em]">
              Make sense of any codebase before you inherit it.
            </h1>
            <p className="m-0 max-w-[540px] text-[17px] leading-7 text-slate">
              Paste a public repo link. In minutes, five agents hand you a cited takeover assessment: risk, effort and a plan, with every claim linked to the code that proves it.
            </p>
            <div className="flex flex-col gap-2">
              <Link href="/assess" className="cs-btn cs-btn-primary self-start">
                <CirclePlay aria-hidden="true" size={20} strokeWidth={1.5} />
                Watch a 30-second run
              </Link>
              <p className="m-0 text-[13px] leading-5 text-slate">A recorded run, replayed at 4× speed: see every agent plan, check and hand off.</p>
            </div>
            <RepoForm id="repo-url" placeholder="https://github.com/owner/repo" />
          </div>

          <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-2.5">
            <div className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-[13px] leading-5 text-slate">clinic-portal @ 4e1c9a7</span>
                  <h2 className="m-0 text-[22px] font-semibold leading-[30px]">Takeover assessment</h2>
                </div>
                <RiskChip level="high" />
              </div>
              <div className="flex flex-wrap gap-4">
                <div className="flex flex-[1_1_180px] flex-col gap-0.5 rounded-lg bg-paper p-4">
                  <span className="text-[13px] leading-5 text-slate">Effort range</span>
                  <span className="text-[22px] font-semibold leading-[30px]">6–10 person-weeks</span>
                  <span className="text-[13px] leading-5 text-slate">Assumes one senior and two mid-level engineers</span>
                </div>
                <div className="flex flex-[1_1_180px] flex-col gap-0.5 rounded-lg bg-paper p-4">
                  <span className="text-[13px] leading-5 text-slate">Recommendation</span>
                  <span>Take it on. Fix the two used vulnerabilities and add tests before upgrading the framework.</span>
                </div>
              </div>
              <div>
                <h3 className="mb-1 mt-0 text-[13px] font-semibold leading-5 text-slate">Top risks</h3>
                <ul className="m-0 list-none p-0">
                  {[
                    ["Database password in plain text in a connection string", "high", "Web.config:12–14"],
                    ["lodash 4.17.15 has a known advisory, and its template function is called", "high", "scripts/reports.js:31"],
                    ["Targets an end-of-life .NET Framework version", "medium", "ClinicPortal.csproj:9"],
                  ].map(([text, level, cite]) => (
                    <li key={cite} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line py-3">
                      <span className="flex-[1_1_260px]">{text}</span>
                      <RiskChip level={level as "high" | "medium"} />
                      <SampleCite>{cite}</SampleCite>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="m-0 text-[13px] leading-5 text-slate">Sample report on a made-up repository.</p>
          </div>
        </section>

        <section aria-labelledby="proof-title" className="border-t border-line bg-surface">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-10 sm:px-8">
            <h2 id="proof-title" className="m-0 text-[13px] font-semibold leading-5 text-slate">Measured on our test repo with {PROOF.plantedTotal} planted issues</h2>
            <div className="flex flex-wrap gap-8">
              <Stat value={PROOF.plantedFound === null ? null : `${PROOF.plantedFound} of ${PROOF.plantedTotal}`} label="planted issues found" />
              <Stat value={PROOF.minutesPerRun === null ? null : `${PROOF.minutesPerRun} min`} label="per assessment" />
              <Stat value={PROOF.costPerRunUsd === null ? null : `$${PROOF.costPerRunUsd.toFixed(2)}`} label="model cost per assessment" />
            </div>
          </div>
        </section>

        <section aria-labelledby="ssi-title" className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 py-16 sm:px-8">
          <div className="flex max-w-[720px] flex-col gap-3">
            <p className="m-0 text-[13px] font-semibold leading-5 text-signal-deep">Why SSI needs this</p>
            <h2 id="ssi-title" className="m-0 text-[30px] font-semibold leading-[38px] tracking-[-0.01em]">Day one of every maintenance takeover</h2>
            <p className="m-0 text-[17px] leading-7 text-slate">
              Every takeover starts the same way: senior engineers spend days reading someone else&apos;s code before anyone can price the work or plan the first sprint. CodeSense does that first pass in minutes.
            </p>
          </div>
          <div className="flex flex-wrap gap-6">
            {VALUE.map((v) => (
              <div key={v.title} className="flex min-w-0 flex-[1_1_260px] flex-col gap-2 border-t-2 border-signal pt-4">
                <h3 className="m-0 text-[17px] font-semibold leading-[26px]">{v.title}</h3>
                <p className="m-0 text-slate">{v.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="why-title" className="border-y border-line bg-surface">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 py-14 sm:px-8">
            <h2 id="why-title" className="m-0 text-[22px] font-semibold leading-[30px]">Why you can trust the first pass</h2>
            <div className="flex flex-wrap gap-8">
              {WHY.map(({ Icon, title, body }) => (
                <div key={title} className="flex min-w-0 flex-[1_1_220px] flex-col gap-2">
                  <Icon aria-hidden="true" size={24} strokeWidth={1.5} color="var(--signal-deep)" />
                  <h3 className="m-0 text-[17px] font-semibold leading-[26px]">{title}</h3>
                  <p className="m-0 text-slate">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-title" className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 py-20 sm:px-8">
          <div className="flex max-w-[680px] flex-col gap-3">
            <h2 id="how-title" className="m-0 text-[30px] font-semibold leading-[38px] tracking-[-0.01em]">Five agents investigate like a takeover team</h2>
            <p className="m-0 text-[17px] leading-7 text-slate">
              A lead agent plans the questions. Investigators answer them from the code. A critic checks every answer and sends the gaps back until the plan holds up.
            </p>
          </div>
          <ol className="m-0 flex list-none flex-wrap gap-6 p-0">
            {STEPS.map((s) => (
              <li key={s.title} className="flex min-w-0 flex-[1_1_190px]">
                <Link
                  href={`/how-it-works#${s.anchor}`}
                  className="group flex w-full flex-col gap-2.5 rounded-xl border border-line bg-surface p-4 text-ink no-underline hover:border-signal"
                >
                  <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-full text-sm font-semibold" style={{ background: s.color, color: "var(--on-agent)" }}>
                    {s.letter}
                  </span>
                  <h3 className="m-0 text-[17px] font-semibold leading-[26px] text-ink">{s.title}</h3>
                  <p className="m-0 flex-1 text-slate">{s.body}</p>
                  <span className="text-[13px] font-semibold text-signal-deep group-hover:underline">How it works →</span>
                </Link>
              </li>
            ))}
          </ol>
          <div className="flex flex-col gap-4">
            <h3 className="m-0 text-[22px] font-semibold leading-[30px]">A team, not a script</h3>
            <div className="flex flex-wrap gap-6">
              {TEAM_NOT_SCRIPT.map((t) => (
                <div key={t.title} className="flex min-w-0 flex-[1_1_260px] flex-col gap-1">
                  <h4 className="m-0 text-[17px] font-semibold leading-[26px]">{t.title}</h4>
                  <p className="m-0 text-slate">{t.body}</p>
                </div>
              ))}
            </div>
            <p className="m-0 text-[13px] leading-5 text-slate">
              No agent framework: the whole flow reads in two files, <code className="font-mono">lib/agent.ts</code> and <code className="font-mono">lib/crew.ts</code>.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-6">
            <div className="flex flex-col gap-1">
              <h3 className="m-0 text-[17px] font-semibold leading-[26px]">Every step is visible as it happens</h3>
              <p className="m-0 text-slate">Watch the Lead plan, the investigators answer in parallel and the critic send gaps back, on a recorded sample run.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/how-it-works" className="cs-btn cs-btn-secondary">See the full agent flow</Link>
              <Link href="/assess" className="cs-btn cs-btn-secondary">View replay</Link>
            </div>
          </div>
        </section>

        <section id="get" aria-labelledby="get-title" className="border-y border-line bg-surface">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 py-20 sm:px-8">
            <div className="flex max-w-[680px] flex-col gap-3">
              <h2 id="get-title" className="m-0 text-[30px] font-semibold leading-[38px] tracking-[-0.01em]">One report, read top-down</h2>
              <p className="m-0 text-[17px] leading-7 text-slate">It opens with the decision and keeps the evidence one click away.</p>
            </div>
            <div className="flex flex-wrap gap-6">
              <Card title="Takeover assessment" body="A risk rating, an effort range with its assumptions, the top risks and a recommendation, on one screen.">
                <RiskChip level="high" />
                <span className="text-[13px] leading-5 text-slate">6–10 person-weeks</span>
              </Card>
              <Card title="Onboarding Q&A" body="How to run it, the main flows, and where data and auth live, each answer linked to its lines.">
                <span className="text-[13px] leading-5 text-slate">How does a request reach the database?</span>
                <SampleCite>Data/PatientRepository.cs:40–72</SampleCite>
              </Card>
              <Card title="Risks in context" body="Every advisory with its fixed version, and whether the code actually uses the affected package.">
                <RiskChip level="high">High risk · used in 2 files</RiskChip>
                <RiskChip level="low">Low risk · never imported</RiskChip>
              </Card>
              <Card title="Modernization plan" body="Quick wins, next quarter and big bets, each step with its effort, its risk and the evidence behind it.">
                {["Quick wins", "Next quarter", "Big bets"].map((p) => (
                  <span key={p} className="rounded-full border border-muted px-3 py-0.5 text-[13px] font-semibold leading-5">{p}</span>
                ))}
              </Card>
            </div>
            <p className="m-0 text-slate">Plus a verification log of every answer sent back, every gap chased and every plan change, with the critic&apos;s reason.</p>
          </div>
        </section>

        <section id="who" aria-labelledby="who-title" className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 py-20 sm:px-8">
          <h2 id="who-title" className="m-0 text-[30px] font-semibold leading-[38px] tracking-[-0.01em]">Built for the SSI teams who inherit code</h2>
          <div className="flex flex-wrap gap-6">
            {WHO.map((w) => (
              <div key={w.who} className="flex min-w-0 flex-[1_1_240px] flex-col gap-2 rounded-xl border border-line bg-surface p-6">
                <span className="text-[13px] font-semibold leading-5 text-signal-deep">{w.who}</span>
                <h3 className="m-0 text-[17px] font-semibold leading-[26px]">{w.title}</h3>
                <p className="m-0 text-slate">{w.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section data-theme="dark" aria-labelledby="cta-title" className="border-y border-line bg-paper text-ink">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-10 px-4 py-20 sm:px-8">
            <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-3">
              <h2 id="cta-title" className="m-0 text-[30px] font-semibold leading-[38px] tracking-[-0.01em]">Know what you&apos;re inheriting.</h2>
              <p className="m-0 text-[17px] leading-7 text-slate">Paste a repo and have a cited first pass before your first meeting about it.</p>
            </div>
            <div className="min-w-0 flex-[1_1_460px]">
              <RepoForm id="repo-url-2" placeholder="https://gitlab.com/group/project" dark primary />
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function Card({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-3 rounded-xl border border-line bg-paper p-6">
      <h3 className="m-0 text-[17px] font-semibold leading-[26px]">{title}</h3>
      <p className="m-0 text-slate">{body}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}
