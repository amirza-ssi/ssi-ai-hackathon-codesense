import type { RepoRef } from "./types";

// Pure, so both the server and the browser can build citation links.
// Pinned to the commit SHA so links never drift.
export function permalink(repo: Pick<RepoRef, "host" | "path" | "sha">, file: string, a: number, b?: number): string | null {
  const end = b && b !== a ? b : undefined;
  const base = `https://${repo.host}/${repo.path}`;
  const f = file.split("/").map(encodeURIComponent).join("/");
  const host = repo.host.toLowerCase();

  if (host === "github.com") return `${base}/blob/${repo.sha}/${f}#L${a}${end ? `-L${end}` : ""}`;
  if (host === "gitlab.com" || host.startsWith("gitlab.")) return `${base}/-/blob/${repo.sha}/${f}#L${a}${end ? `-${end}` : ""}`;
  if (host === "codeberg.org" || host.startsWith("gitea.")) return `${base}/src/commit/${repo.sha}/${f}#L${a}${end ? `-L${end}` : ""}`;
  if (host === "bitbucket.org") return `${base}/src/${repo.sha}/${f}#lines-${a}${end ? `:${end}` : ""}`;
  return null; // unknown host: the UI shows the cited lines inline instead
}

export const evidenceKey = (path: string, a: number, b: number) => `${path}:${a}-${b}`;
