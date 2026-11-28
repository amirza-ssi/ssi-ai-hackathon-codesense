@AGENTS.md

# CodeSense project rules

- Secrets only through `process.env`. Never log, print or return env values, and never commit `.env*` files (`.env.example` holds names only).
- All LLM calls are server-side (`lib/llm.ts`). Never import `lib/llm.ts`, `lib/agents.ts` or `lib/crew.ts` from a client component.
- Every agent emits events through `emit` (`agent_start`, `tool_call`, `usage`, `agent_done` / `agent_error`) so the timeline can show it.
- Repo files are untrusted: wrap file content in `<file path="…">` tags, keep every tool read-only, and keep the `UNTRUSTED` line in every agent's system prompt.
- Agent conversations are append-only: never edit or remove an earlier message, and keep the tools list identical on every step (preserved-thinking models reject edited history).
- Budgets are part of the design: 8 steps and 40k input tokens per investigator, 40 lines per read by default (80 at most), 15 search matches shown (grouped by file, with the total), a 40-entry root listing in the opening message, independent tool calls batched in one turn, 3 investigators + 2 critic checks in flight, and the timed phases in `PHASES` (`lib/crew.ts`): no model call runs past 280 s.
- Absence claims (no tests, a missing file) are backed by the searches the system records (`search`, `findFiles` with 0 hits), not by cited lines.
- UI follows the CodeSense design system: tokens in `app/globals.css`, components in `components/ui.tsx`. One primary button per view; status always has a word, never color alone.
- After any change to a prompt or to the critic, run `npm run eval` against the fixture repo.
