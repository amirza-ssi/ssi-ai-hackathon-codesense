/*
 * Check that a repo loads and reads correctly, with no model calls.
 *
 *   npm run check-repo -- https://github.com/owner/repo [search-pattern]
 */
import { formatSearch, listDir, loadRepo, readLines, search } from "../lib/repo";
import { prepass } from "../lib/prepass";
import { permalink } from "../lib/permalink";

async function main() {
  const [url, pattern = "import|require|using "] = process.argv.slice(2);
  if (!url) throw new Error("Usage: npm run check-repo -- <repo url> [search pattern]");

  const t = Date.now();
  const repo = await loadRepo(url);
  const { facts, deps } = prepass(repo);
  const ok = (label: string, value: unknown) => console.log(`✓ ${label.padEnd(14)} ${value}`);

  ok("Loaded", `${repo.ref.host}/${repo.ref.path} @ ${repo.ref.sha.slice(0, 7)} (${repo.ref.branch}) in ${Date.now() - t} ms`);
  ok("Files", `${repo.files.size} text files kept`);
  ok("Root", listDir(repo, "").join("  "));
  ok("Languages", facts.languages.map((l) => `${l.ext} ${l.files}`).join(", ") || "none");
  ok("Stack", facts.stack.map((s) => `${s.name} ${s.version}`).join(", ") || "none detected");
  ok("Entry points", facts.entryPoints.join(", ") || "none found");
  ok("Tests", facts.testCount ? `${facts.testCount} files, e.g. ${facts.tests[0]}` : "none found");
  ok("CI", facts.ci.join(", ") || "none found");
  ok("README run", facts.readmeRun ? facts.readmeRun.split("\n")[0] : "no run section found");
  ok("Dependencies", `${deps.length} (${deps.filter((d) => d.source === "lockfile").length} from lockfiles); lockfiles: ${facts.lockfiles.join(", ") || "none"}`);
  if (deps.length) console.log("                 " + deps.slice(0, 8).map((d) => `${d.name}@${d.version}`).join(", ") + (deps.length > 8 ? ", …" : ""));
  ok("Not checked", facts.unpinnedDeps.count ? `${facts.unpinnedDeps.count} with version ranges and no lockfile, e.g. ${facts.unpinnedDeps.examples.slice(0, 5).join(", ")}` : "none");

  const result = search(repo, pattern);
  ok("Search", `"${pattern}" → ${result.total}${result.totalIsLowerBound ? "+" : ""} matches, ${result.matches.length} shown`);
  formatSearch(result).split("\n").slice(1, 6).forEach((h) => console.log("                 " + h));

  const file = result.matches[0]?.path ?? facts.readme ?? [...repo.files.keys()][0];
  console.log(`\n${readLines(repo, file, 1, 10)}`);
  console.log(`\nPermalink: ${permalink(repo.ref, file, 1, 10) ?? "(unknown host: the UI shows the lines inline)"}`);
}

main().catch((err) => {
  console.error(`✗ ${err.message}`);
  process.exit(1);
});
