import type { Facts, StackItem } from "./types";
import type { Repo } from "./repo";
import { parseDeps } from "./deps";

/* Plain code, no model: emitted within seconds so the timeline moves immediately. */

const ENTRY = /^(program\.cs|startup\.cs|global\.asax(\.cs)?|main\.(py|go|rs|ts|js|java|kt)|app\.(py|ts|js)|index\.(ts|js|tsx|jsx)|server\.(ts|js)|manage\.py|wsgi\.py|asgi\.py|application\.java|mainactivity\.(kt|java))$/i;
const CI = /^(\.github\/workflows\/.+\.ya?ml|\.gitlab-ci\.yml|azure-pipelines\.yml|jenkinsfile|\.circleci\/config\.yml|bitbucket-pipelines\.yml|\.travis\.yml|appveyor\.yml|\.drone\.yml)$/i;
const TEST = /(^|\/)(tests?|__tests__|spec|specs|e2e|cypress)\/|\.(test|spec)\.\w+$|(^|\/)test_[^/]+\.py$|tests?\.csproj$|_test\.go$/i;
const FRAMEWORKS: Record<string, string> = {
  react: "React", next: "Next.js", vue: "Vue", "@angular/core": "Angular", angular: "AngularJS", svelte: "Svelte",
  express: "Express", koa: "Koa", fastify: "Fastify", "@nestjs/core": "NestJS", jquery: "jQuery",
  django: "Django", flask: "Flask", fastapi: "FastAPI", rails: "Rails", "laravel/framework": "Laravel",
  "org.springframework.boot:spring-boot-starter-web": "Spring Boot", "org.springframework.boot:spring-boot-starter": "Spring Boot",
  "org.springframework:spring-core": "Spring Framework", "Microsoft.AspNet.Mvc": "ASP.NET MVC",
  "Microsoft.AspNetCore.App": "ASP.NET Core", EntityFramework: "Entity Framework", "Microsoft.EntityFrameworkCore": "EF Core",
  typescript: "TypeScript",
};

export function prepass(repo: Repo): { facts: Facts; deps: ReturnType<typeof parseDeps>["deps"] } {
  const paths = [...repo.files.keys()];
  const { deps, lockfiles, unpinned } = parseDeps(repo);

  const langs = new Map<string, number>();
  for (const p of paths) {
    const m = p.match(/\.([a-z0-9]+)$/i);
    if (m) langs.set(m[1].toLowerCase(), (langs.get(m[1].toLowerCase()) ?? 0) + 1);
  }

  const stack: StackItem[] = [];
  const pushStack = (s: StackItem) => {
    if (!stack.some((x) => x.name === s.name && x.version === s.version)) stack.push(s);
  };
  for (const d of deps) if (FRAMEWORKS[d.name]) pushStack({ name: FRAMEWORKS[d.name], version: d.version, file: d.file });

  const scripts: Facts["scripts"] = [];
  for (const [p, lines] of repo.files) {
    const f = p.split("/").pop()!;
    const text = () => lines.join("\n");
    if (/\.(cs|fs|vb)proj$/.test(f)) {
      for (const m of text().matchAll(/<TargetFrameworks?>([^<]+)<\/TargetFrameworks?>/g)) for (const t of m[1].split(";")) pushStack({ name: ".NET target", version: t.trim(), file: p });
      for (const m of text().matchAll(/<TargetFrameworkVersion>([^<]+)<\/TargetFrameworkVersion>/g)) pushStack({ name: ".NET Framework", version: m[1].replace(/^v/, ""), file: p });
    } else if (f === "package.json") {
      try {
        const j = JSON.parse(text()) as { engines?: { node?: string }; scripts?: Record<string, string> };
        if (j.engines?.node) pushStack({ name: "Node.js", version: j.engines.node, file: p });
        for (const [name, command] of Object.entries(j.scripts ?? {}).slice(0, 12)) scripts.push({ name, command, file: p });
      } catch {}
    } else if (f === ".nvmrc" || f === ".node-version") pushStack({ name: "Node.js", version: lines[0]?.trim() ?? "", file: p });
    else if (f === ".python-version") pushStack({ name: "Python", version: lines[0]?.trim() ?? "", file: p });
    else if (f === "global.json") {
      const m = text().match(/"version"\s*:\s*"([^"]+)"/);
      if (m) pushStack({ name: ".NET SDK", version: m[1], file: p });
    } else if (f === "go.mod") {
      const m = text().match(/^go\s+([\d.]+)/m);
      if (m) pushStack({ name: "Go", version: m[1], file: p });
    } else if (f === "pyproject.toml") {
      const m = text().match(/python\s*=\s*"([^"]+)"|requires-python\s*=\s*"([^"]+)"/);
      if (m) pushStack({ name: "Python", version: m[1] ?? m[2], file: p });
    } else if (f === "pom.xml") {
      const m = text().match(/<(?:maven\.compiler\.release|maven\.compiler\.source|java\.version|release|source)>\s*([\d.]+)\s*</);
      if (m) pushStack({ name: "Java", version: m[1], file: p });
    } else if (/^build\.gradle(\.kts)?$/.test(f)) {
      const m = text().match(/(?:sourceCompatibility|languageVersion\.set\(JavaLanguageVersion\.of)\s*[=(]?\s*['"]?(?:JavaVersion\.VERSION_)?([\d._]+)/);
      if (m) pushStack({ name: "Java", version: m[1].replace("_", "."), file: p });
    } else if (/^Dockerfile/i.test(f)) {
      for (const m of text().matchAll(/^FROM\s+([^\s]+)/gim)) pushStack({ name: "Docker base", version: m[1], file: p });
    } else if (f === "Makefile") {
      for (const l of lines) {
        const m = l.match(/^([a-zA-Z][\w-]*):/);
        if (m && scripts.length < 20) scripts.push({ name: m[1], command: "make " + m[1], file: p });
      }
    }
  }

  const readmePath = paths.filter((p) => /^readme(\.md|\.rst|\.txt)?$/i.test(p.split("/").pop()!)).sort((a, b) => a.split("/").length - b.split("/").length)[0] ?? null;
  let readmeRun: string | null = null;
  if (readmePath) {
    const lines = repo.files.get(readmePath)!;
    const start = lines.findIndex((l) => /^#{1,4}\s.*(run|start|install|setup|getting started|usage|develop|build)/i.test(l));
    if (start >= 0) {
      const level = lines[start].match(/^#+/)![0].length;
      let end = lines.findIndex((l, i) => i > start && new RegExp(`^#{1,${level}}\\s`).test(l));
      if (end < 0) end = Math.min(lines.length, start + 40);
      readmeRun = `${readmePath}:${start + 1}-${end}\n` + lines.slice(start, end).join("\n").slice(0, 1500);
    }
  }

  const testFiles = paths.filter((p) => TEST.test(p));
  const facts: Facts = {
    repo: repo.ref,
    fileCount: paths.length,
    languages: [...langs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([ext, files]) => ({ ext, files })),
    stack: stack.slice(0, 20),
    entryPoints: paths.filter((p) => ENTRY.test(p.split("/").pop()!)).slice(0, 15),
    scripts: scripts.slice(0, 20),
    tests: testFiles.slice(0, 20),
    testCount: testFiles.length,
    ci: paths.filter((p) => CI.test(p)),
    docker: paths.filter((p) => /(^|\/)(dockerfile[^/]*|docker-compose[^/]*\.ya?ml|compose\.ya?ml)$/i.test(p)).slice(0, 10),
    readme: readmePath,
    readmeRun,
    depCount: deps.length,
    unpinnedDeps: unpinned,
    lockfiles,
  };
  return { facts, deps };
}

export function factsForPrompt(f: Facts): string {
  return JSON.stringify(
    { ...f, repo: `${f.repo.host}/${f.repo.path}@${f.repo.sha.slice(0, 7)}`, tests: f.testCount ? { count: f.testCount, examples: f.tests } : "none found", ci: f.ci.length ? f.ci : "none found" },
    null,
    1
  );
}
