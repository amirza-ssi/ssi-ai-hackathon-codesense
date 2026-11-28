# CodeSense

**Make sense of any codebase before you inherit it.**

CodeSense is the takeover assessment for any codebase. Paste a public repo link and, in minutes, get a cited risk rating, effort range and modernization plan, with every claim linked to the lines that prove it. It is a first pass that makes engineers faster, never a replacement for their review.

## How it works

```
Prepass ─► Lead ─► Investigators ─► Critic ─► Planner ─► Report
 (code)     ▲         ▲   ▲          │  │ │      ▲        (code)
            │         │   └── redo ──┘  │ │      │
            └──── gaps ─────────────────┘ └ plan review
 Auditor ───┘ (traces each serious advisory into the code)
```

| Step | Model | What it does |
| --- | --- | --- |
| Prepass | none | Loads the repo once into memory; finds the stack, entry points, tests, CI, Docker, README run steps and dependency versions (lockfiles first). |
| Lead | `MODEL_SMART` | Plans 5–8 takeover questions from a fixed checklist plus the repo's specifics; replans once from the critic's gaps. |
| Investigators | `MODEL_FAST` | One question each, 3 in parallel, with read-only `search`, `findFiles`, `readLines` and `listDir`. They cite line ranges; the system pulls the lines itself. |
| Auditor | `MODEL_FAST` | OSV.dev advisories plus deps.dev latest versions; hands each high or critical advisory to an investigator to check whether it's used. |
| Critic | `MODEL_SMART` | Checks every answer as it lands (code checks first, then support and specificity), finds gaps, and reviews the plan's evidence and sequencing. |
| Planner | `MODEL_SMART` | Risk rating, effort range, top risks, recommendation and a three-phase plan; checks end-of-life claims with endoflife.date. Revises once. |

Stop rules: one redo per answer, one replan round, one plan revision. Runs are split into timed phases (`PHASES` in `lib/crew.ts`): new investigations start in the first 150 s, the planner starts by 200 s, and no model call runs past 280 s, so a run always returns a report (marked partial if it ran short) before Vercel's 300 s limit. Each agent has a step and token budget, and agent conversations are append-only. Absence claims such as "no tests" are backed by the searches the system records (`search` and `findFiles` with 0 hits).

## The code

The whole flow fits in a few files:

- `lib/agent.ts`: the agent loop (tools, a `submit` tool, budgets, compaction, events)
- `lib/crew.ts`: the orchestrator
- `lib/agents.ts`: the five agents' prompts, tools and schemas
- `lib/repo.ts`: repo loading (GitHub zipball, or a depth-1 `isomorphic-git` clone for any HTTPS host and as a fallback), and the read-only tools
- `lib/prepass.ts` and `lib/deps.ts`: plain-code facts and dependency parsing
- `lib/public-data.ts`: OSV.dev, deps.dev and endoflife.date
- `app/api/run/route.ts`: the streaming NDJSON route
- `components/assess/*`: the flow strip, timeline (a `useReducer` over events) and report tabs

The UI uses the CodeSense design system: tokens in `app/globals.css`, components in `components/ui.tsx`.

## Prompt caching

Each agent step resends the conversation, so the model keeps re-reading a prefix it has already seen. `lib/agent.ts` adds Anthropic `cache_control` markers (LiteLLM passes them through) so that prefix is billed as a cache read, about a tenth of normal input:

- on the system prompt of every call, which is identical across all investigators and all critic checks;
- on the newest message, only for agents that loop (investigators, Auditor, Planner): one- and two-call agents would pay the cache-write premium without reading it back.

Markers go on a per-request copy, so the stored conversation stays append-only. The timeline shows each agent's cached tokens and the report shows the run total. Set `PROMPT_CACHE=off` if your proxy or model rejects the field.

## Exporting a report

The report header has **Export Markdown** and **Export PDF**, for complete and partial reports alike. Both render from one structure (`lib/report-doc.ts`), so they always match: summary, top risks, dependency advisories, the modernization plan, the onboarding Q&A with its citations and absence searches, and the verification log. Citations link to the exact lines at the commit.

- Markdown: `lib/export.ts`, GitHub-flavoured, ready for a ticket, wiki or email.
- PDF: `lib/report-pdf.tsx`, built in the browser with `@react-pdf/renderer`, which loads only when someone exports. It embeds Inter and JetBrains Mono from `public/fonts` (SIL OFL, see the licenses there), so symbols and accented text render.
- `package.json` pins `@react-pdf/font` to 4.1.2 with an override: newer releases bring a second copy of `pdfkit`, and the browser build then fails with "Standard font Helvetica is not registered".

## Run it locally

```bash
cp .env.example .env.local   # then fill in the values
npm install
npm run dev
```

Open http://localhost:3000. The assessment page opens on a recorded run; **Run live** needs `LITELLM_API_KEY` and `LITELLM_BASE_URL`.

| Variable | Purpose |
| --- | --- |
| `LITELLM_API_KEY` | Organizer-issued key; server-side only |
| `LITELLM_BASE_URL` | LiteLLM proxy URL |
| `MODEL_FAST` | Investigators, auditor (recommended: Claude Haiku 5.5) |
| `MODEL_SMART` | Lead, critic, planner (recommended: Claude Sonnet 5.5) |
| `PROMPT_CACHE` | `on` (default) adds Anthropic prompt-caching markers through LiteLLM; `off` for a proxy or model that rejects them |
| `TOOL_CHOICE` | `auto` (default); `required` only for models that accept forced tool use |
| `GITHUB_TOKEN` | Optional; fine-grained, public repos read-only |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared store for the report cache and run limits (set by the Vercel Marketplace Upstash integration) |
| `LIVE_RUNS_PER_HOUR` | Live runs per IP per hour (default 5) |
| `LIVE_RUNS_PER_DAY` | Live runs across everyone per day (default 100) |

Deploy on Vercel Hobby: import the repo, add the variables under Project → Settings → Environment Variables. The route sets `maxDuration = 300`.

## The recorded run

Until you record a real one, the replay is a **sample run on a made-up repository** (`lib/sample-run.ts`). To replace it, run your fixture repo live, press **Download events**, and save the file as `public/replays/featured.ndjson`. The page plays that file at 4× speed when it exists.

## Eval

Build a small public fixture repo with about 10 planted issues and keep the answer key outside it. Then:

```bash
npm run eval -- https://github.com/you/clinic-portal ../answer-key.json
```

Result: *finds N of 10 planted issues* (fill in once measured).

## Limits

- Public `https://` git repos only; no SSH, no private repos. Hosts are checked before anything is fetched (`lib/net-guard.ts`): IP addresses, `localhost`, internal names and non-standard ports are refused, and every connection, redirects included, must resolve to a public address. Repos over about 50 MB, or clones over 30 seconds, are refused.
- Reports are cached by repo and commit for 7 days, so the same commit is never paid for twice; only complete reports are cached. The cache and the live-run limits use Upstash Redis when it is configured, and fall back to memory (per server instance) when it isn't. If the store is unreachable, runs go ahead rather than failing.
- Version parsing covers npm, PyPI, NuGet, Go, Maven, crates.io, RubyGems and Packagist. Only exact versions are checked against OSV: lockfile versions, and exact pins in manifests (labelled "declared"). Version ranges with no lockfile (`^4`, `>=2.31`, `1.*`) aren't guessed; the report counts them as not checked and says so.
- endoflife.date's v1 API is in beta and may change.
