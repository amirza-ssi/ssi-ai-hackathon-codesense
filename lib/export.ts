import { permalink } from "./permalink";
import type { Evidence, PlanItem, Report } from "./types";

/* The assessment as Markdown, for a client email. */
export function toMarkdown(r: Report): string {
  const cite = (e: Evidence) => {
    const label = `${e.path}:${e.startLine}${e.endLine !== e.startLine ? `–${e.endLine}` : ""}`;
    const href = permalink(r.repo, e.path, e.startLine, e.endLine);
    return href ? `[\`${label}\`](${href})` : `\`${label}\``;
  };
  const cites = (ev: Evidence[]) => (ev.length ? ev.map(cite).join(", ") : "_unverified_");
  const out: string[] = [`# Takeover assessment: ${r.repo.path}`, "", `Commit \`${r.repo.sha.slice(0, 7)}\` · ${new Date().toISOString().slice(0, 10)}${r.partial ? " · **partial report**" : ""}`, ""];
  const a = r.assessment;
  if (a) {
    out.push(
      `**Risk:** ${a.risk} · **Effort:** ${a.effortWeeks.min}–${a.effortWeeks.max} person-weeks (${a.assumptions})`,
      "",
      `**Recommendation:** ${a.recommendation}`,
      "",
      "## Top risks",
      ...a.topRisks.map((t) => `- **${t.severity}** ${t.title} (${cites(t.evidence)})`),
      ""
    );
  }
  if (r.findings.length) {
    out.push("## Dependency advisories", "", "| Package | Advisories | Severity | Fixed in | Usage |", "| --- | --- | --- | --- | --- |");
    for (const f of r.findings) out.push(`| ${f.package}@${f.version} | ${f.advisories.join(", ")} | ${f.severity} | ${f.fixedIn ?? "—"} | ${f.usage ?? "not traced"} |`);
    out.push("");
  }
  if (r.phases) {
    const phase = (title: string, items: PlanItem[]) => [`### ${title}`, ...(items.length ? items.map((i) => `- **${i.title}** (effort ${i.effort}, ${i.risk} risk). ${i.why} ${cites(i.evidence)}`) : ["- Nothing in this phase."]), ""];
    out.push("## Modernization plan", "", ...phase("Quick wins", r.phases.quickWins), ...phase("Next quarter", r.phases.nextQuarter), ...phase("Big bets", r.phases.bigBets));
  }
  out.push("## Onboarding Q&A", "");
  for (const q of r.questions) {
    const ans = r.answers.find((x) => x.questionId === q.id);
    if (!ans) continue;
    const searched = ans.searches?.length ? ` · searched with no matches: ${ans.searches.map((s) => `\`${s.pattern}\``).join(", ")}` : "";
    out.push(`### ${q.question}`, "", `_${ans.status}, ${ans.confidence} confidence_`, "", ans.answer, "", `Evidence: ${ans.evidence.length ? cites(ans.evidence) : "none cited"}${searched}`, "");
  }
  out.push("---", "CodeSense is a first pass that speeds engineers up, never a replacement for their review.");
  return out.join("\n");
}
