/*
 * Eval: run the crew on your planted-issue fixture and compare the report with a private answer key.
 *
 *   npm run eval -- https://github.com/you/clinic-portal ../answer-key.json
 *
 * Keep the answer key OUTSIDE the fixture repo, or the agents will read it. Format:
 *   [{ "id": "lodash-used", "describe": "lodash _.template is reachable", "match": "lodash", "file": "scripts/reports.js" }, ...]
 * An issue counts as found when `match` (a case-insensitive regex) appears in a risk, plan item, finding or answer,
 * and, if `file` is given, that item cites the file.
 */
import fs from "node:fs";
import { runCrew } from "../lib/crew";
import type { Evidence, Report } from "../lib/types";

type Key = { id: string; describe: string; match: string; file?: string }[];

function items(r: Report): { text: string; evidence: Evidence[] }[] {
  const out: { text: string; evidence: Evidence[] }[] = [];
  r.assessment?.topRisks.forEach((t) => out.push({ text: t.title, evidence: t.evidence }));
  if (r.phases) [...r.phases.quickWins, ...r.phases.nextQuarter, ...r.phases.bigBets].forEach((i) => out.push({ text: `${i.title} ${i.why}`, evidence: i.evidence }));
  r.findings.forEach((f) => out.push({ text: `${f.package} ${f.summary} ${f.usage ?? ""}`, evidence: f.usageEvidence ?? [] }));
  r.answers.forEach((a) => out.push({ text: a.answer, evidence: a.evidence }));
  return out;
}

async function main() {
  const [url, keyPath] = process.argv.slice(2);
  if (!url || !keyPath) throw new Error("Usage: npm run eval -- <fixture repo url> <answer-key.json>");
  const key = JSON.parse(fs.readFileSync(keyPath, "utf8")) as Key;
  const started = Date.now();
  const report = await runCrew(url, () => {});
  const all = items(report);
  let found = 0;
  for (const k of key) {
    const re = new RegExp(k.match, "i");
    const hit = all.some((i) => re.test(i.text) && (!k.file || i.evidence.some((e) => e.path === k.file)));
    if (hit) found++;
    console.log(`${hit ? "found " : "MISSED"}  ${k.id}: ${k.describe}`);
  }
  console.log(`\nFinds ${found} of ${key.length} planted issues · ${((Date.now() - started) / 1000).toFixed(0)} s · ${report.tokens.toLocaleString("en-US")} tokens${report.partial ? " · partial report" : ""}`);
  console.log("Review the report by hand for false alarms: anything flagged that isn't in the key.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
