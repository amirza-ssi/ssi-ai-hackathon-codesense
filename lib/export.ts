import { buildReportDoc, type Cite, type ReportDoc } from "./report-doc";
import type { Report } from "./types";

/* The report as Markdown, for a client email, a ticket or a wiki page. */

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n+/g, " ");
const link = (c: Cite) => (c.href ? `[\`${c.label}\`](${c.href})` : `\`${c.label}\``);
const links = (cs: Cite[]) => cs.map(link).join(", ");

export function toMarkdown(r: Report): string {
  return renderMarkdown(buildReportDoc(r));
}

export function renderMarkdown(d: ReportDoc): string {
  const out: string[] = [];
  const commit = d.commitUrl ? `[\`${d.commit}\`](${d.commitUrl})` : `\`${d.commit}\``;
  out.push(`# Takeover assessment: ${d.repoLabel}`, "");
  out.push(`[${d.repoUrl}](${d.repoUrl}) · commit ${commit} · generated ${d.generated} by CodeSense`, "");
  if (d.partial) out.push("> **Partial report.** The run stopped before every step finished. What's here was checked; what's missing is listed in the verification log.", "");

  const a = d.assessment;
  if (a) {
    out.push("## Summary", "");
    out.push(`| Risk | Effort | Recommendation |`, `| --- | --- | --- |`);
    out.push(`| **${a.riskLabel}** | ${a.effort}<br>_${cell(a.assumptions)}_ | ${cell(a.recommendation)} |`, "");
    out.push("### Top risks", "");
    for (const t of a.topRisks) out.push(`- **${t.levelLabel}:** ${t.title}${t.cites.length ? ` (${links(t.cites)})` : ""}`);
    out.push("");
  } else {
    out.push("## Summary", "", "_The run stopped before the planner finished, so there is no risk rating. The answers that did finish are below._", "");
  }
  out.push(`_${d.stats.verified} of ${d.stats.answered} answers verified · ${d.stats.asked} questions asked · ${d.stats.minutes} min · ${d.stats.tokens} tokens${d.stats.cached ? ` (${d.stats.cached} from cache)` : ""}_`, "");

  out.push("## Dependency advisories", "");
  if (d.findings.length) {
    out.push("| Package | Advisories | Severity | Fixed in | Used in code? |", "| --- | --- | --- | --- | --- |");
    for (const f of d.findings) {
      const pkg = `\`${f.pkg}\`${f.declared ? " _(declared, no lockfile)_" : ""}<br>${cell(f.summary)}`;
      const usage = `${f.usageLabel}${f.cites.length ? `<br>${links(f.cites)}` : ""}`;
      out.push(`| ${pkg} | ${f.advisories.map((x) => `[${x.label}](${x.href})`).join("<br>")} | ${f.severityLabel} | ${f.fixedIn}${f.latest ? ` (latest ${f.latest})` : ""} | ${usage} |`);
    }
    out.push("");
  } else {
    out.push(`_${d.findingsNote}_`, "");
  }
  if (d.uncheckedNote) out.push(`> ${d.uncheckedNote}`, "");

  if (d.phases) {
    out.push("## Modernization plan", "");
    for (const p of d.phases) {
      out.push(`### ${p.title}`, "");
      if (!p.items.length) out.push("- Nothing in this phase.");
      for (const i of p.items) out.push(`- **${i.title}** (effort ${i.effort}, ${i.riskLabel.toLowerCase()}). ${i.why}${i.cites.length ? ` ${links(i.cites)}` : ""}`);
      out.push("");
    }
  }

  out.push("## Onboarding Q&A", "");
  for (const q of d.qa) {
    out.push(`### ${q.question}`, "");
    out.push(`_${q.verified ? "Verified" : "Unverified"} · ${q.confidence} confidence${q.redone ? " · redone after critic review" : ""}_`, "");
    out.push(q.answer.trim(), "");
    if (q.criticNote) out.push(`> Critic: ${q.criticNote}`, "");
    const ev: string[] = [];
    if (q.cites.length) ev.push(`Evidence: ${links(q.cites)}`);
    if (q.absence.length) ev.push(`Searched, no matches: ${q.absence.map((s) => `\`${s}\``).join(", ")}`);
    if (!ev.length) ev.push("_No evidence cited._");
    out.push(ev.join(" · "), "");
  }

  if (d.log.length) {
    out.push("## Verification log", "", "| Time | Event | Detail |", "| --- | --- | --- |");
    for (const l of d.log) out.push(`| ${l.at} | ${l.kind} | ${cell(l.detail)} |`);
    out.push("");
  }

  out.push("---", "", `_${d.disclaimer}_`, "");
  return out.join("\n");
}
