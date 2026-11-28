import Link from "next/link";
import { FileText, CircleCheck, Crosshair, Flag, CirclePlay } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site";
import { RiskChip } from "@/components/ui";

/* Landing page, built from the "CodeSense landing page" design. */

const SampleCite = ({ children }: { children: string }) => <span className="cs-cite cursor-default">{children}</span>;

function RepoForm({ id, placeholder, dark }: { id: string; placeholder: string; dark?: boolean }) {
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
        <button type="submit" className="cs-btn cs-btn-primary">
          Assess repo
        </button>
      </div>
      {!dark && <p className="m-0 text-[13px] leading-5 text-slate">GitHub, GitLab, Bitbucket or any public HTTPS git host. No sign-up.</p>}
    </form>
  );
}

const WHY = [
  { Icon: FileText, title: "Cited, not summarized", body: "Every claim links to exact lines at a fixed commit, so a reviewer can check it in one click." },
  { Icon: CircleCheck, title: "Checked, not one-shot", body: "A critic agent rejects weak answers, finds gaps and challenges the plan before anyone sees it." },
  { Icon: Crosshair, title: "Risk in context", body: "A flagged package is traced into the code, so the report says whether it's used, not just that it exists." },
  { Icon: Flag, title: "Decision first", body: "A risk rating, effort range and recommendation on one screen, with the detail one click below." },
];

const STEPS = [
  { letter: "L", color: "var(--agent-lead)", title: "1. Lead", body: "Plans the questions a takeover team would ask, and decides when the work is done." },
  { letter: "I", color: "var(--agent-investigators)", title: "2. Investigators", body: "Answer one question each, in parallel, searching the code and citing the lines." },
  { letter: "A", color: "var(--agent-auditor)", title: "3. Auditor", body: "Checks dependencies against public advisories, then asks an investigator whether each one is used." },
  { letter: "C", color: "var(--agent-critic)", title: "4. Critic", body: "Rejects answers the cited lines don't support, finds gaps and challenges the plan." },
  { letter: "P", color: "var(--agent-planner)", title: "5. Planner", body: "Turns verified findings into a risk rating, an effort range and a phased plan." },
];

const WHO = [
  { who: "Presales and bid managers", title: "Price takeovers on evidence, not guesswork.", body: "An effort range with its assumptions, and the top risks to price in." },
  { who: "Delivery leads", title: "Know the first month before day one.", body: "Quick wins, sequencing, and the risks to raise with the client." },
  { who: "Engineers joining the project", title: "Answers to “how does this work?” with the lines attached.", body: "Run steps, main flows, and where auth and data live." },
  { who: "Client CTOs", title: "A free health check of your codebase.", body: "A shareable report, and a clear view of what a takeover involves." },
];

export default function Home() {
  return (
    <>
      <SiteHeader>
        <Link href="/how-it-works" className="text-[15px] text-slate no-underline hover:text-ink">How it works</Link>
        <a href="#get" className="text-[15px] text-slate no-underline hover:text-ink">What you get</a>
        <a href="#who" className="text-[15px] text-slate no-underline hover:text-ink">Who it&apos;s for</a>
        <Link href="/assess" className="cs-btn cs-btn-primary">Assess a repo</Link>
      </SiteHeader>

      <main id="top">
        <section aria-labelledby="hero-title" className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-14 px-4 pb-20 pt-18 sm:px-8">
          <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-6">
            <p className="m-0 flex items-center gap-2 text-[13px] font-semibold leading-5 text-signal-deep">
              <span aria-hidden="true" className="size-2 rounded-full bg-signal" />
              The takeover assessment for any codebase
            </p>
            <h1 id="hero-title" className="m-0 max-w-[560px] text-[40px] font-semibold leading-[48px] tracking-[-0.02em]">
              Make sense of any codebase before you inherit it.
            </h1>
            <p className="m-0 max-w-[540px] text-[17px] leading-7 text-slate">
              Paste a public repo link. In under two minutes, five agents hand you a cited takeover assessment: risk, effort and a plan, with every claim linked to the code that proves it.
            </p>
            <RepoForm id="repo-url" placeholder="https://github.com/owner/repo" />
            <Link href="/assess" className="inline-flex min-h-11 items-center gap-2 self-start text-[15px] font-semibold text-signal-deep no-underline">
              <CirclePlay aria-hidden="true" size={20} strokeWidth={1.5} />
              Watch a recorded run
            </Link>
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
              <li key={s.title} className="flex min-w-0 flex-[1_1_190px] flex-col gap-2.5">
                <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-full text-sm font-semibold" style={{ background: s.color, color: "var(--on-agent)" }}>
                  {s.letter}
                </span>
                <h3 className="m-0 text-[17px] font-semibold leading-[26px]">{s.title}</h3>
                <p className="m-0 text-slate">{s.body}</p>
              </li>
            ))}
          </ol>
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
          <h2 id="who-title" className="m-0 text-[30px] font-semibold leading-[38px] tracking-[-0.01em]">Built for the people who inherit code</h2>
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

        <section data-theme="dark" aria-labelledby="cta-title" className="bg-paper text-ink">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-10 px-4 py-20 sm:px-8">
            <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-3">
              <h2 id="cta-title" className="m-0 text-[30px] font-semibold leading-[38px] tracking-[-0.01em]">Know what you&apos;re inheriting.</h2>
              <p className="m-0 text-[17px] leading-7 text-slate">Paste a repo and have a cited first pass before your first meeting about it.</p>
            </div>
            <div className="min-w-0 flex-[1_1_460px]">
              <RepoForm id="repo-url-2" placeholder="https://gitlab.com/group/project" dark />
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
