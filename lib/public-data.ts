import type { Dep } from "./types";

/* Free public data only: OSV.dev, deps.dev, endoflife.date. None needs a key. */

const UA = { "User-Agent": "codesense" };

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { ...UA, ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} returned ${res.status}`);
  return (await res.json()) as T;
}

/** POST /v1/querybatch: returns advisory IDs only, in query order. */
export async function osvBatch(deps: Pick<Dep, "ecosystem" | "name" | "version">[]): Promise<{ package: string; ecosystem: string; version: string; ids: string[] }[]> {
  const out: { package: string; ecosystem: string; version: string; ids: string[] }[] = [];
  for (let i = 0; i < deps.length; i += 500) {
    const chunk = deps.slice(i, i + 500);
    const res = await getJson<{ results: { vulns?: { id: string }[] }[] }>("https://api.osv.dev/v1/querybatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ queries: chunk.map((d) => ({ package: { ecosystem: d.ecosystem, name: d.name }, version: d.version })) }),
    });
    res.results.forEach((r, j) => {
      const ids = (r.vulns ?? []).map((v) => v.id);
      if (ids.length) out.push({ package: chunk[j].name, ecosystem: chunk[j].ecosystem, version: chunk[j].version, ids });
    });
  }
  return out;
}

type OsvRecord = {
  id: string;
  summary?: string;
  details?: string;
  aliases?: string[];
  severity?: { type: string; score: string }[];
  database_specific?: { severity?: string };
  affected?: { package?: { name: string; ecosystem: string }; ranges?: { events: Record<string, string>[] }[]; ecosystem_specific?: unknown }[];
};

/** GET /v1/vulns/{id}: summary, severity and fixed versions, trimmed for the model. */
export async function osvVuln(id: string, pkg?: string) {
  const v = await getJson<OsvRecord>(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`);
  const affected = (v.affected ?? []).filter((a) => !pkg || a.package?.name.toLowerCase() === pkg.toLowerCase());
  const fixed = affected.flatMap((a) => (a.ranges ?? []).flatMap((r) => r.events.map((e) => e.fixed).filter(Boolean)));
  return {
    id: v.id,
    aliases: v.aliases ?? [],
    summary: v.summary ?? (v.details ?? "").slice(0, 300),
    details: (v.details ?? "").slice(0, 600),
    severity: v.database_specific?.severity ?? null,
    cvss: v.severity?.map((s) => s.score) ?? [],
    fixedIn: [...new Set(fixed)],
  };
}

const DEPS_DEV_SYSTEM: Record<string, string> = { npm: "npm", PyPI: "pypi", NuGet: "nuget", Go: "go", Maven: "maven", "crates.io": "cargo" };

/** deps.dev: the version marked isDefault. */
export async function latestVersion(system: string, name: string): Promise<{ latest: string | null }> {
  const sys = DEPS_DEV_SYSTEM[system] ?? system.toLowerCase();
  const j = await getJson<{ versions?: { versionKey: { version: string }; isDefault?: boolean }[] }>(
    `https://api.deps.dev/v3/systems/${sys}/packages/${encodeURIComponent(name)}`
  );
  return { latest: j.versions?.find((v) => v.isDefault)?.versionKey.version ?? null };
}

/** endoflife.date API v1 (beta): releases with their end-of-life status. */
export async function eolLookup(product: string) {
  const j = await getJson<{ result?: { name?: string; releases?: Record<string, unknown>[] } } & Record<string, unknown>>(
    `https://endoflife.date/api/v1/products/${encodeURIComponent(product.toLowerCase())}`
  );
  const releases = (j.result?.releases ?? []).slice(0, 15).map((r) => ({
    name: r.name,
    isEol: r.isEol,
    eolFrom: r.eolFrom,
    isMaintained: r.isMaintained,
    latest: (r.latest as { name?: string } | undefined)?.name ?? null,
  }));
  return { product, releases };
}
