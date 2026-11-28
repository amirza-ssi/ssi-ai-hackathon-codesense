import type { Dep } from "./types";
import type { Repo } from "./repo";

/* Dependency versions, parsed in plain code. Lockfiles first; manifests are "declared". */

const clean = (v: string) => v.trim().replace(/^[\^~>=<v\s]+/, "").split(/[\s,|]/)[0];
const isVersion = (v: string) => /^\d+(\.\d+)*([-.+][\w.]+)?$/.test(v);
const base = (p: string) => p.split("/").pop()!;
const dirOf = (p: string) => p.split("/").slice(0, -1).join("/");

function json<T>(lines: string[]): T | null {
  try {
    return JSON.parse(lines.join("\n")) as T;
  } catch {
    return null;
  }
}

export function parseDeps(repo: Repo): { deps: Dep[]; lockfiles: string[] } {
  const out: Dep[] = [];
  const lockfiles: string[] = [];
  const lockedDirs = new Map<string, Set<string>>(); // ecosystem -> dirs that have a lockfile
  const lock = (eco: string, file: string) => {
    lockfiles.push(file);
    if (!lockedDirs.has(eco)) lockedDirs.set(eco, new Set());
    lockedDirs.get(eco)!.add(dirOf(file));
  };
  const add = (d: Dep) => {
    if (d.name && isVersion(d.version)) out.push(d);
  };

  // Pass 1: lockfiles
  for (const [p, lines] of repo.files) {
    const f = base(p);
    if (f === "package-lock.json" || f === "npm-shrinkwrap.json") {
      const j = json<{ packages?: Record<string, { version?: string }>; dependencies?: Record<string, { version?: string }> }>(lines);
      if (!j) continue;
      lock("npm", p);
      if (j.packages) {
        for (const [k, v] of Object.entries(j.packages)) {
          if (!k.startsWith("node_modules/") || !v.version) continue;
          add({ ecosystem: "npm", name: k.slice(k.lastIndexOf("node_modules/") + 13), version: v.version, source: "lockfile", file: p });
        }
      } else if (j.dependencies) {
        for (const [k, v] of Object.entries(j.dependencies)) if (v.version) add({ ecosystem: "npm", name: k, version: v.version, source: "lockfile", file: p });
      }
    } else if (f === "yarn.lock") {
      lock("npm", p);
      let current: string | null = null;
      for (const l of lines) {
        const head = l.match(/^"?(@?[^@"\s]+)@[^:]*:?\s*$/);
        if (head && !l.startsWith(" ")) current = head[1];
        const ver = l.match(/^\s+version:?\s+"?([^"\s]+)"?/);
        if (ver && current) {
          add({ ecosystem: "npm", name: current, version: ver[1], source: "lockfile", file: p });
          current = null;
        }
      }
    } else if (f === "Pipfile.lock") {
      const j = json<Record<string, Record<string, { version?: string }>>>(lines);
      if (!j) continue;
      lock("PyPI", p);
      for (const sec of ["default", "develop"]) for (const [k, v] of Object.entries(j[sec] ?? {})) if (v.version) add({ ecosystem: "PyPI", name: k, version: clean(v.version), source: "lockfile", file: p });
    } else if (f === "poetry.lock" || f === "uv.lock" || f === "Cargo.lock") {
      const eco = f === "Cargo.lock" ? "crates.io" : "PyPI";
      lock(eco, p);
      let name: string | null = null;
      for (const l of lines) {
        const n = l.match(/^name = "([^"]+)"/);
        if (n) name = n[1];
        const v = l.match(/^version = "([^"]+)"/);
        if (v && name) {
          add({ ecosystem: eco, name, version: v[1], source: "lockfile", file: p });
          name = null;
        }
      }
    } else if (f === "packages.lock.json") {
      const j = json<{ dependencies?: Record<string, Record<string, { resolved?: string }>> }>(lines);
      if (!j?.dependencies) continue;
      lock("NuGet", p);
      for (const fw of Object.values(j.dependencies)) for (const [k, v] of Object.entries(fw)) if (v.resolved) add({ ecosystem: "NuGet", name: k, version: v.resolved, source: "lockfile", file: p });
    } else if (f === "composer.lock") {
      const j = json<{ packages?: { name: string; version: string }[] }>(lines);
      if (!j?.packages) continue;
      lock("Packagist", p);
      for (const d of j.packages) add({ ecosystem: "Packagist", name: d.name, version: clean(d.version), source: "lockfile", file: p });
    } else if (f === "Gemfile.lock") {
      lock("RubyGems", p);
      for (const l of lines) {
        const m = l.match(/^ {4}([\w.-]+) \(([\d.]+)\)/);
        if (m) add({ ecosystem: "RubyGems", name: m[1], version: m[2], source: "lockfile", file: p });
      }
    } else if (f === "go.sum") {
      lock("Go", p);
    }
  }

  const locked = (eco: string, p: string) => lockedDirs.get(eco)?.has(dirOf(p)) ?? false;

  // Pass 2: manifests, only where no lockfile covers the same folder
  for (const [p, lines] of repo.files) {
    const f = base(p);
    if (f === "package.json" && !locked("npm", p)) {
      const j = json<{ dependencies?: Record<string, string>; devDependencies?: Record<string, string> }>(lines);
      for (const [k, v] of Object.entries({ ...(j?.dependencies ?? {}), ...(j?.devDependencies ?? {}) })) add({ ecosystem: "npm", name: k, version: clean(v), source: "declared", file: p });
    } else if (/^requirements.*\.txt$/.test(f) && !locked("PyPI", p)) {
      for (const l of lines) {
        const m = l.match(/^\s*([A-Za-z0-9_.\-\[\]]+)\s*==\s*([\w.]+)/);
        if (m) add({ ecosystem: "PyPI", name: m[1].replace(/\[.*\]/, ""), version: m[2], source: "declared", file: p });
      }
    } else if (f === "packages.config") {
      for (const l of lines) {
        const m = l.match(/<package\s+id="([^"]+)"\s+version="([^"]+)"/i);
        if (m) add({ ecosystem: "NuGet", name: m[1], version: m[2], source: "declared", file: p });
      }
    } else if (/\.(cs|fs|vb)proj$/.test(f) && !locked("NuGet", p)) {
      const text = lines.join("\n");
      for (const m of text.matchAll(/<PackageReference\s+Include="([^"]+)"\s+Version="([^"]+)"/gi)) add({ ecosystem: "NuGet", name: m[1], version: clean(m[2]), source: "declared", file: p });
      for (const m of text.matchAll(/<PackageReference\s+Include="([^"]+)"\s*>\s*<Version>([^<]+)<\/Version>/gi)) add({ ecosystem: "NuGet", name: m[1], version: clean(m[2]), source: "declared", file: p });
    } else if (f === "go.mod") {
      for (const l of lines) {
        const m = l.match(/^\s*(?:require\s+)?([\w.\-/]+\.[\w.\-/]+)\s+(v[\w.\-+]+)/);
        if (m) add({ ecosystem: "Go", name: m[1], version: m[2].replace(/^v/, ""), source: locked("Go", p) ? "lockfile" : "declared", file: p });
      }
    } else if (f === "pom.xml") {
      const text = lines.join("\n");
      for (const m of text.matchAll(/<dependency>\s*<groupId>([^<]+)<\/groupId>\s*<artifactId>([^<]+)<\/artifactId>\s*<version>([^<$]+)<\/version>/g)) add({ ecosystem: "Maven", name: `${m[1]}:${m[2]}`, version: m[3].trim(), source: "declared", file: p });
    }
  }

  const seen = new Set<string>();
  const deps = out.filter((d) => {
    const k = `${d.ecosystem}|${d.name}|${d.version}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { deps: deps.slice(0, 600), lockfiles };
}
