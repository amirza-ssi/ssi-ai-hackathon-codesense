import type { Answer, CrewEvent, Evidence, Facts, Finding, Question, Report, RepoRef, Role, TimedEvent } from "./types";

/*
 * A SAMPLE run on a made-up repository ("clinic-portal"), used for the landing replay until you
 * record a real one. It is illustrative, not output from a real run. To replace it, run your
 * fixture repo live, press "Download events" and save the file as public/replays/featured.ndjson.
 */

const repo: RepoRef = { url: "https://example.invalid/sample/clinic-portal", host: "example.invalid", path: "sample/clinic-portal", name: "clinic-portal", sha: "4e1c9a7b2d0f5e8a1c3b6d9e0f2a4c6e8b1d3f5a", branch: "main" };
const ev = (path: string, startLine: number, endLine = startLine): Evidence => ({ path, startLine, endLine });

const facts: Facts = {
  repo,
  fileCount: 214,
  languages: [{ ext: "cs", files: 96 }, { ext: "cshtml", files: 41 }, { ext: "js", files: 23 }, { ext: "config", files: 6 }, { ext: "json", files: 4 }],
  stack: [
    { name: ".NET Framework", version: "4.6.1", file: "ClinicPortal.csproj" },
    { name: "ASP.NET MVC", version: "5.2.3", file: "packages.config" },
    { name: "Entity Framework", version: "6.1.3", file: "packages.config" },
    { name: "jQuery", version: "3.3.1", file: "package.json" },
  ],
  entryPoints: ["Global.asax.cs", "App_Start/RouteConfig.cs"],
  scripts: [{ name: "build", command: "node scripts/build-assets.js", file: "package.json" }],
  tests: [],
  testCount: 0,
  ci: [],
  docker: [],
  readme: "README.md",
  readmeRun: "README.md:5-14\n## Running locally\n1. Open ClinicPortal.sln in Visual Studio\n2. Run `./scripts/setup-db.ps1`\n3. Press F5",
  depCount: 31,
  unpinnedDeps: { count: 0, examples: [] },
  lockfiles: [],
};

const Q: Question[] = [
  { id: "q-run-locally", question: "How do I run it locally?", why: "The team needs a working build on day one.", startHints: ["README.md", "ClinicPortal.sln"] },
  { id: "q-user-flows", question: "What are the main user flows?", why: "Flows set the scope of regression testing.", startHints: ["Controllers/", "App_Start/RouteConfig.cs"] },
  { id: "q-data-access", question: "How does a request reach the database?", why: "Data access is where takeover estimates go wrong.", startHints: ["Data/", "Web.config"] },
  { id: "q-auth-secrets", question: "How are auth and secrets handled?", why: "Secrets in config and missing auth are day-one risks.", startHints: ["Web.config", "[Authorize]"] },
  { id: "q-test-deploy", question: "How is it tested and deployed?", why: "No tests changes how risky every upgrade is.", startHints: ["*.Tests.csproj", ".github/"] },
  { id: "q-upgrade", question: "What breaks in a move from .NET Framework 4.6.1 to .NET 8?", why: "The framework is end-of-life; the client will ask.", startHints: ["System.Web", "Global.asax.cs"] },
  { id: "q-reports-js", question: "What does the reports front end do, and how is it built?", why: "It is the only JavaScript in the repo and has its own build step.", startHints: ["scripts/"] },
];

const A: Record<string, Omit<Answer, "status" | "redone">> = {
  "q-run-locally": { questionId: "q-run-locally", confidence: "medium", answer: "Open `ClinicPortal.sln` in Visual Studio and press F5 (IIS Express). The README's step 2 calls `scripts/setup-db.ps1`, **which doesn't exist** in the repo, so the database must be created by hand from `Data/Schema.sql`.", evidence: [ev("README.md", 5, 14), ev("Data/Schema.sql", 1, 20)], searches: [{ kind: "files", pattern: "setup-db*", hits: 0 }] },
  "q-user-flows": { questionId: "q-user-flows", confidence: "high", answer: "Three flows: patients book and cancel appointments (`AppointmentsController`), staff view the daily schedule (`ScheduleController`), and admins export billing reports (`AdminController.Export`).", evidence: [ev("Controllers/AppointmentsController.cs", 18, 64), ev("Controllers/AdminController.cs", 12, 30)] },
  "q-data-access": { questionId: "q-data-access", confidence: "high", answer: "Controllers call `PatientRepository` directly. `FindByName` builds SQL by **string concatenation** with the search term, an injection risk. Other queries go through Entity Framework 6 (`ClinicContext`).", evidence: [ev("Data/PatientRepository.cs", 40, 72), ev("Data/ClinicContext.cs", 8, 22)] },
  "q-auth-secrets": { questionId: "q-auth-secrets", confidence: "high", answer: "Forms authentication with `[Authorize]` on most controllers, but `AdminController.Export` has **no auth check**. The SQL connection string in `Web.config` holds a **plain-text password**.", evidence: [ev("Controllers/AdminController.cs", 24, 30), ev("Web.config", 12, 14)] },
  "q-test-deploy": { questionId: "q-test-deploy", confidence: "high", answer: "There are **no test projects** and **no CI configuration**. Deployment appears to be a manual Web Deploy publish profile (`Properties/PublishProfiles/Prod.pubxml`).", evidence: [ev("Properties/PublishProfiles/Prod.pubxml", 1, 18)], searches: [{ pattern: "xunit|nunit|mstest|\\[TestMethod\\]|\\[Fact\\]", hits: 0 }, { pattern: "Tests?\\.csproj", hits: 0 }, { pattern: "\\.github/workflows|azure-pipelines|Jenkinsfile|\\.gitlab-ci", hits: 0 }] },
  "q-upgrade": { questionId: "q-upgrade", confidence: "medium", answer: "`System.Web` is used throughout: `HttpContext.Current` in 9 files, `Global.asax` lifecycle events and Forms auth. Each needs an ASP.NET Core equivalent. EF6 can stay at first (EF 6.4 runs on .NET 8).", evidence: [ev("Global.asax.cs", 10, 38), ev("Helpers/SessionHelper.cs", 5, 22)] },
  "q-reports-js": { questionId: "q-reports-js", confidence: "high", answer: "`scripts/reports.js` renders billing tables with `_.template` from lodash, bundled by `scripts/build-assets.js`. `scripts/legacy-charts.js` is referenced by nothing.", evidence: [ev("scripts/reports.js", 28, 34), ev("scripts/build-assets.js", 1, 15)] },
  "q-db-name": { questionId: "q-db-name", confidence: "high", answer: "`Web.config` points at `ClinicPortal` while `appsettings.json` (read only by `Tools/Importer`) points at `ClinicPortalDev`. The web app uses `Web.config`; the importer would write to a different database.", evidence: [ev("Web.config", 12, 14), ev("appsettings.json", 2, 4)] },
  "trace-lodash": { questionId: "trace-lodash", confidence: "high", usage: "used", answer: "lodash is imported in `scripts/reports.js` and `_.template` is called on line 31 with report data, so the advisory applies.", evidence: [ev("scripts/reports.js", 3), ev("scripts/reports.js", 31)] },
  "trace-newtonsoft-json": { questionId: "trace-newtonsoft-json", confidence: "high", usage: "never-imported", answer: "Newtonsoft.Json is listed in `packages.config`, but no `.cs` file has `using Newtonsoft.Json`. It can be removed.", evidence: [ev("packages.config", 9)] },
};

const findings: Finding[] = [
  { package: "lodash", ecosystem: "npm", version: "4.17.15", versionSource: "declared", advisories: ["GHSA-35jh-r3h4-6jhm", "GHSA-p6mc-m468-83gw"], summary: "Command injection in template; prototype pollution in zipObjectDeep.", severity: "high", fixedIn: "4.17.21", latest: "4.17.21", usage: "used", usageEvidence: [ev("scripts/reports.js", 31)] },
  { package: "Newtonsoft.Json", ecosystem: "NuGet", version: "12.0.3", versionSource: "declared", advisories: ["GHSA-5crp-9r3c-p9vr"], summary: "Improper handling of exceptional conditions (deep nesting).", severity: "high", fixedIn: "13.0.1", latest: "13.0.3", usage: "never-imported", usageEvidence: [ev("packages.config", 9)] },
];

const excerpts: Record<string, string> = {
  "Web.config:12-14": '12:     <add name="ClinicDb"\n13:          connectionString="Server=sql01;Database=ClinicPortal;User Id=portal;Password=Winter2019!;"\n14:          providerName="System.Data.SqlClient" />',
  "scripts/reports.js:31-31": "31:   var html = _.template(tpl)(reportData);",
  "scripts/reports.js:3-3": "3: var _ = require('lodash');",
  "scripts/reports.js:28-34": "28: function renderBilling(reportData) {\n29:   var tpl = document.getElementById('billing-tpl').innerHTML;\n30:   // render rows client-side\n31:   var html = _.template(tpl)(reportData);\n32:   $('#billing').html(html);\n33: }\n34: ",
  "Controllers/AdminController.cs:24-30": "24:     // GET /admin/export\n25:     public ActionResult Export(string month)\n26:     {\n27:         var rows = _billing.ForMonth(month);\n28:         return File(Csv.Write(rows), \"text/csv\", $\"billing-{month}.csv\");\n29:     }\n30: ",
  "Data/PatientRepository.cs:40-72": '40:     public IList<Patient> FindByName(string term)\n41:     {\n42:         var sql = "SELECT * FROM Patients WHERE LastName LIKE \'%" + term + "%\'";\n43:         using (var cmd = new SqlCommand(sql, _conn))\n44:         {\n45:             return Map(cmd.ExecuteReader());\n46:         }\n47:     }',
  "ClinicPortal.csproj:9-9": "9:     <TargetFrameworkVersion>v4.6.1</TargetFrameworkVersion>",
  "appsettings.json:2-4": '2:   "ConnectionStrings": {\n3:     "Clinic": "Server=sql01;Database=ClinicPortalDev;Trusted_Connection=True;"\n4:   }',
  "packages.config:9-9": '9:   <package id="Newtonsoft.Json" version="12.0.3" targetFramework="net461" />',
  "README.md:5-14": "5: ## Running locally\n6: \n7: 1. Open ClinicPortal.sln in Visual Studio\n8: 2. Run `./scripts/setup-db.ps1`\n9: 3. Press F5",
};

const assessment: Report["assessment"] = {
  risk: "high",
  effortWeeks: { min: 6, max: 10 },
  assumptions: "Assumes one senior and two mid-level engineers",
  recommendation: "Take it on. Fix the two used vulnerabilities and add tests before upgrading the framework.",
  topRisks: [
    { title: "Database password in plain text in a connection string", severity: "high", evidence: [ev("Web.config", 12, 14)] },
    { title: "lodash 4.17.15 has a known advisory, and its template function is called", severity: "high", evidence: [ev("scripts/reports.js", 31)] },
    { title: "Billing export endpoint has no auth check", severity: "high", evidence: [ev("Controllers/AdminController.cs", 24, 30)] },
    { title: "SQL built by string concatenation in patient search", severity: "high", evidence: [ev("Data/PatientRepository.cs", 40, 72)] },
    { title: "Targets an end-of-life .NET Framework version", severity: "medium", evidence: [ev("ClinicPortal.csproj", 9)] },
  ],
};

const phases: Report["phases"] = {
  quickWins: [
    { title: "Move the connection-string password to a secret store and rotate it", why: "It is committed in plain text.", effort: "S", risk: "low", evidence: [ev("Web.config", 12, 14)], advisoryIds: [], eolProduct: null },
    { title: "Upgrade lodash to 4.17.21", why: "The vulnerable _.template is called with report data.", effort: "S", risk: "low", evidence: [ev("scripts/reports.js", 31)], advisoryIds: ["GHSA-35jh-r3h4-6jhm"], eolProduct: null },
    { title: "Add [Authorize(Roles = \"Admin\")] to AdminController.Export", why: "Anyone can download billing data.", effort: "S", risk: "low", evidence: [ev("Controllers/AdminController.cs", 24, 30)], advisoryIds: [], eolProduct: null },
    { title: "Parameterize PatientRepository.FindByName", why: "The search term is concatenated into SQL.", effort: "S", risk: "low", evidence: [ev("Data/PatientRepository.cs", 40, 72)], advisoryIds: [], eolProduct: null },
    { title: "Remove Newtonsoft.Json and scripts/legacy-charts.js", why: "Neither is referenced.", effort: "S", risk: "low", evidence: [ev("packages.config", 9)], advisoryIds: ["GHSA-5crp-9r3c-p9vr"], eolProduct: null },
  ],
  nextQuarter: [
    { title: "Add integration tests for the three user flows and a CI build", why: "There are no tests, so no upgrade can be checked.", effort: "M", risk: "medium", evidence: [ev("Controllers/AppointmentsController.cs", 18, 64)], advisoryIds: [], eolProduct: null },
    { title: "Fix the README run steps and reconcile the two database names", why: "New engineers can't run it from the README, and the importer targets a different database.", effort: "S", risk: "low", evidence: [ev("README.md", 5, 14), ev("appsettings.json", 2, 4)], advisoryIds: [], eolProduct: null },
  ],
  bigBets: [
    { title: "Migrate from .NET Framework 4.6.1 to ASP.NET Core on .NET 8", why: "4.6.1 is out of support; System.Web is used in 9 files.", effort: "L", risk: "high", evidence: [ev("ClinicPortal.csproj", 9), ev("Global.asax.cs", 10, 38)], advisoryIds: [], eolProduct: "dotnetfx" },
  ],
};

/* Build the timeline. Times are ms from the start of the run. */
export function sampleEvents(): TimedEvent[] {
  const T0 = 1_800_000_000_000;
  const out: TimedEvent[] = [];
  const at = (ms: number, e: CrewEvent) => out.push({ t: T0 + ms, ...e } as TimedEvent);
  let id = 0;
  const start = (ms: number, role: Role, label: string, budget = 40_000) => {
    const run = `s-${role}-${++id}`;
    at(ms, { type: "agent_start", run, role, label, budget });
    return run;
  };
  const answerOf = (qid: string, redone = false): Answer => ({ ...A[qid], status: "verified", redone });

  at(0, { type: "status", message: "Downloading the repository" });
  const pre = start(0, "prepass", "Prepass", 0);
  at(3200, { type: "facts", facts });
  at(3300, { type: "agent_done", run: pre, summary: "214 files · 31 packages · 4 stack facts" });

  const lead = start(3400, "lead", "Lead", 20_000);
  const aud = start(3400, "auditor", "Auditor");
  at(5200, { type: "tool_call", run: aud, tool: "osvVuln", args: { id: "GHSA-35jh-r3h4-6jhm", package: "lodash" } });
  at(8900, { type: "usage", run: lead, used: 4812, budget: 20_000 });
  at(9300, { type: "plan", questions: Q });
  at(9300, { type: "agent_done", run: lead, summary: "7 questions planned" });
  at(9800, { type: "tool_call", run: aud, tool: "osvVuln", args: { id: "GHSA-5crp-9r3c-p9vr", package: "Newtonsoft.Json" } });

  // First wave, 3 at a time.
  const wave: [string, number, number, [string, unknown][], number][] = [
    ["q-run-locally", 9500, 27_000, [["readLines", { path: "README.md", from: 1, to: 40 }], ["search", { pattern: "setup-db" }], ["listDir", { path: "Data" }]], 11_204],
    ["q-user-flows", 9500, 31_000, [["listDir", { path: "Controllers" }], ["readLines", { path: "Controllers/AppointmentsController.cs", from: 1, to: 80 }], ["readLines", { path: "Controllers/AdminController.cs", from: 1, to: 40 }]], 15_870],
    ["q-data-access", 9500, 30_200, [["search", { pattern: "connectionString" }], ["search", { pattern: "SqlCommand", pathGlob: "*.cs" }], ["readLines", { path: "Data/PatientRepository.cs", from: 30, to: 80 }]], 18_240],
  ];
  const invRuns: Record<string, string> = {};
  let n = 0;
  for (const [qid, s, e, tools, used] of wave) {
    const run = start(s, "investigator", `Investigator ${++n}`);
    invRuns[qid] = run;
    tools.forEach(([tool, args], i) => at(s + 2500 + i * 4500, { type: "tool_call", run, tool, args }));
    at(e - 500, { type: "usage", run, used, budget: 40_000 });
    at(e, { type: "agent_done", run, summary: `${A[qid].confidence} confidence · ${A[qid].evidence.length} citations` });
  }
  // Auditor finishes and hands off traces.
  at(14_000, { type: "usage", run: aud, used: 9_120, budget: 40_000 });
  at(14_200, { type: "agent_done", run: aud, summary: "2 packages with advisories · 2 to trace" });
  at(14_300, { type: "handoff", from: "Auditor", to: "Investigators", reason: "2 advisories to trace" });

  const check = (ms: number, qid: string, verdict: "ok" | "redo", reason: string, dur = 3500) => {
    const run = start(ms, "critic", `Critic · ${qid}`, 15_000);
    at(ms + dur - 300, { type: "usage", run, used: 3_100 + (ms % 1000), budget: 15_000 });
    at(ms + dur, { type: "agent_done", run, summary: verdict === "ok" ? "Answer holds up" : "Sent back" });
    at(ms + dur, { type: "verdict", questionId: qid, verdict, reason });
  };
  check(27_100, "q-run-locally", "ok", "Cites the README steps and confirms the script is missing.");
  at(30_700, { type: "answer", answer: answerOf("q-run-locally") });

  // Second wave: auth (gets sent back), tests, traces.
  const run4 = start(27_200, "investigator", "Investigator 4");
  at(29_500, { type: "tool_call", run: run4, tool: "search", args: { pattern: "\\[Authorize" } });
  at(34_000, { type: "tool_call", run: run4, tool: "readLines", args: { path: "Web.config", from: 1, to: 40 } });
  at(39_500, { type: "usage", run: run4, used: 14_020, budget: 40_000 });
  at(40_000, { type: "agent_done", run: run4, summary: "medium confidence · 1 citations" });
  check(30_300, "q-data-access", "ok", "The cited lines show the concatenated SQL in FindByName.");
  at(33_900, { type: "answer", answer: answerOf("q-data-access") });
  check(31_100, "q-user-flows", "ok", "Each flow names its controller and action.");
  at(34_700, { type: "answer", answer: answerOf("q-user-flows") });

  const run5 = start(30_800, "investigator", "Investigator 5");
  at(33_000, { type: "tool_call", run: run5, tool: "search", args: { pattern: "lodash|_\\.template", pathGlob: "*.js" } });
  at(36_500, { type: "tool_call", run: run5, tool: "readLines", args: { path: "scripts/reports.js", from: 1, to: 40 } });
  at(40_500, { type: "usage", run: run5, used: 7_840, budget: 40_000 });
  at(41_000, { type: "agent_done", run: run5, summary: "high confidence · 2 citations" });

  // Critic sends the auth answer back.
  check(40_100, "q-auth-secrets", "redo", "The answer says forms auth is used, but the cited Web.config lines don't mention auth. Cite the <authentication> element or the [Authorize] attributes.");
  at(43_600, { type: "handoff", from: "Critic", to: "Investigator 4", reason: "The cited lines don't mention auth" });
  const run4b = start(43_700, "investigator", "Investigator 4 · redo");
  at(45_800, { type: "tool_call", run: run4b, tool: "search", args: { pattern: "Authorize", pathGlob: "Controllers/**" } });
  at(49_000, { type: "tool_call", run: run4b, tool: "readLines", args: { path: "Controllers/AdminController.cs", from: 1, to: 40 } });
  at(53_500, { type: "usage", run: run4b, used: 12_300, budget: 40_000 });
  at(54_000, { type: "agent_done", run: run4b, summary: "high confidence · 2 citations" });
  check(54_100, "q-auth-secrets", "ok", "Now cites the missing attribute on Export and the password line.");
  at(57_700, { type: "answer", answer: answerOf("q-auth-secrets", true) });

  check(41_100, "trace-lodash", "ok", "Line 31 calls _.template.");
  at(44_700, { type: "answer", answer: answerOf("trace-lodash") });

  const run6 = start(41_200, "investigator", "Investigator 6");
  at(43_500, { type: "tool_call", run: run6, tool: "search", args: { pattern: "Newtonsoft", pathGlob: "*.cs" } });
  at(47_500, { type: "agent_done", run: run6, summary: "high confidence · 1 citations" });
  check(47_600, "trace-newtonsoft-json", "ok", "A repo-wide search finds no using directive.");
  at(51_200, { type: "answer", answer: answerOf("trace-newtonsoft-json") });
  at(51_300, { type: "audit", findings });

  const run7 = start(44_800, "investigator", "Investigator 7");
  at(47_000, { type: "tool_call", run: run7, tool: "search", args: { pattern: "Tests|xunit|nunit|mstest" } });
  at(50_000, { type: "tool_call", run: run7, tool: "listDir", args: { path: ".github" } });
  at(55_000, { type: "agent_done", run: run7, summary: "high confidence · 1 citations" });
  check(55_100, "q-test-deploy", "ok", "Absence of tests and CI is checked by search.");
  at(58_700, { type: "answer", answer: answerOf("q-test-deploy") });

  const run8 = start(51_400, "investigator", "Investigator 8");
  at(53_500, { type: "tool_call", run: run8, tool: "search", args: { pattern: "HttpContext\\.Current", pathGlob: "*.cs" } });
  at(57_000, { type: "tool_call", run: run8, tool: "readLines", args: { path: "Global.asax.cs", from: 1, to: 45 } });
  at(63_000, { type: "agent_done", run: run8, summary: "medium confidence · 2 citations" });
  check(63_100, "q-upgrade", "ok", "Names the System.Web dependencies with file counts.");
  at(66_700, { type: "answer", answer: answerOf("q-upgrade") });

  const run9 = start(55_200, "investigator", "Investigator 9");
  at(57_500, { type: "tool_call", run: run9, tool: "readLines", args: { path: "scripts/build-assets.js", from: 1, to: 30 } });
  at(60_500, { type: "tool_call", run: run9, tool: "search", args: { pattern: "legacy-charts" } });
  at(62_000, { type: "agent_done", run: run9, summary: "high confidence · 2 citations" });
  check(62_100, "q-reports-js", "ok", "Cites the template call and the build script.");
  at(65_700, { type: "answer", answer: answerOf("q-reports-js") });

  // Coverage -> gaps -> replan.
  const cov = start(66_800, "critic", "Critic · coverage", 30_000);
  at(71_000, { type: "usage", run: cov, used: 9_800, budget: 30_000 });
  const gaps = [{ kind: "contradiction" as const, detail: "Web.config names the database ClinicPortal, but appsettings.json names ClinicPortalDev. Which one does the app use?" }];
  at(71_400, { type: "agent_done", run: cov, summary: "1 gap sent to the Lead" });
  at(71_400, { type: "gaps", gaps });
  at(71_500, { type: "handoff", from: "Critic", to: "Lead", reason: "1 gap" });
  const re = start(71_600, "lead", "Lead · replan", 25_000);
  const qDb: Question = { id: "q-db-name", question: "Which database does each component use?", why: "Two config files disagree on the database name.", startHints: ["Web.config", "appsettings.json"] };
  at(75_500, { type: "usage", run: re, used: 6_390, budget: 25_000 });
  at(75_800, { type: "agent_done", run: re, summary: "1 new question" });
  at(75_800, { type: "replan", done: false, questions: [qDb], reason: "The contradiction changes the run steps and the data-migration estimate." });
  const run10 = start(75_900, "investigator", "Investigator 10");
  at(78_000, { type: "tool_call", run: run10, tool: "search", args: { pattern: "ClinicPortalDev|appsettings" } });
  at(82_500, { type: "agent_done", run: run10, summary: "high confidence · 2 citations" });
  check(82_600, "q-db-name", "ok", "Both config lines are cited and the reader of each is named.");
  at(86_200, { type: "answer", answer: answerOf("q-db-name") });

  // Planner -> review -> revision.
  const plan1 = start(86_300, "planner", "Planner", 50_000);
  at(89_000, { type: "tool_call", run: plan1, tool: "eolLookup", args: { product: "dotnetfx" } });
  at(96_500, { type: "usage", run: plan1, used: 21_400, budget: 50_000 });
  at(97_000, { type: "agent_done", run: plan1, summary: "high risk · 5–9 person-weeks" });
  const rev = start(97_100, "critic", "Critic · plan review", 25_000);
  at(101_000, { type: "usage", run: rev, used: 8_900, budget: 25_000 });
  const changes = ["Move \"Add integration tests\" ahead of the framework migration: there are no tests to catch regressions.", "Add the unauthenticated billing export to the quick wins; it is reachable today."];
  at(101_300, { type: "agent_done", run: rev, summary: "2 changes requested" });
  at(101_300, { type: "plan_review", verdict: "revise", changes });
  at(101_400, { type: "handoff", from: "Critic", to: "Planner", reason: "2 changes" });
  const plan2 = start(101_500, "planner", "Planner · revision", 50_000);
  at(108_500, { type: "usage", run: plan2, used: 24_100, budget: 50_000 });
  at(109_000, { type: "agent_done", run: plan2, summary: "high risk · 6–10 person-weeks" });

  const rep = start(109_100, "report", "Report", 0);
  at(109_400, { type: "agent_done", run: rep, summary: "Report ready" });

  const questions = [...Q, { id: "trace-lodash", question: "Is lodash imported, and is _.template called anywhere?", why: "", startHints: [] }, { id: "trace-newtonsoft-json", question: "Is Newtonsoft.Json referenced by any C# file?", why: "", startHints: [] }, qDb];
  const answers = Object.keys(A).map((k) => answerOf(k, k === "q-auth-secrets"));
  const report: Report = {
    repo,
    facts,
    assessment,
    phases,
    questions,
    answers,
    findings,
    log: [
      { kind: "trace", detail: "Auditor sent 2 advisories to the investigators.", t: 14_300 },
      { kind: "redo", detail: "q-auth-secrets: the cited Web.config lines don't mention auth. Cite the <authentication> element or the [Authorize] attributes.", t: 43_600 },
      { kind: "gap", detail: "contradiction: " + gaps[0].detail, t: 71_400 },
      { kind: "replan", detail: "Lead added 1 question: the contradiction changes the run steps and the data-migration estimate.", t: 75_800 },
      ...changes.map((c) => ({ kind: "plan-change" as const, detail: c, t: 101_300 })),
    ],
    excerpts,
    partial: false,
    durationMs: 109_400,
    tokens: 231_480,
  };
  at(109_400, { type: "report", report });
  return out.sort((a, b) => a.t - b.t);
}
