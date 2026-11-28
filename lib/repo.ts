import { unzipSync, strFromU8 } from "fflate";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertPublicHostname, BlockedHostError, publicHttp } from "./net-guard";
import type { RepoRef } from "./types";

/* Load a public repo once, then serve every read from memory. */

const MAX_FILE_BYTES = 200 * 1024;
const MAX_DOWNLOAD_BYTES = 300 * 1024 * 1024; // the archive or checkout, binaries included
const MAX_TEXT_BYTES = 50 * 1024 * 1024; // the text actually loaded into memory
const MB = (n: number) => Math.round(n / 1024 / 1024);
const CLONE_TIMEOUT_MS = 30_000;
const SKIP_DIRS = new Set(["node_modules", "bin", "obj", "dist", "vendor", ".git", "build", "out", ".next", "target", "__pycache__", ".venv", "venv"]);
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|bmp|svgz?|pdf|zip|gz|tgz|7z|rar|jar|war|dll|exe|so|dylib|bin|woff2?|ttf|otf|eot|mp[34]|mov|avi|webm|wav|ogg|psd|ai|sketch|class|pyc|o|a|lib|pdb|nupkg|snk|pfx|keystore)$/i;

export class UserError extends Error {}
const tooMuchText = () => new UserError(`The repository has over ${MB(MAX_TEXT_BYTES)} MB of source text. Try a smaller repository.`);

export type Repo = {
  ref: RepoRef;
  files: Map<string, string[]>; // path -> lines
};

export function parseRepoUrl(input: string): { url: string; host: string; repoPath: string; branch?: string } {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    throw new UserError("That isn't a URL. Paste a public https:// git URL, such as https://github.com/owner/repo.");
  }
  if (u.protocol !== "https:") throw new UserError("Only public https:// git URLs are supported. SSH URLs and private repos are out of scope.");
  if (u.username || u.password) throw new UserError("Remove credentials from the URL. Only public repos are supported.");
  const host = u.hostname.toLowerCase();
  try {
    assertPublicHostname(host, u.port);
  } catch (err) {
    if (err instanceof BlockedHostError) throw new UserError(`${err.message} Paste a public repo URL, such as https://github.com/owner/repo.`);
    throw err;
  }
  let parts = u.pathname.replace(/\.git$/, "").split("/").filter(Boolean);
  let branch: string | undefined;
  // https://github.com/o/r/tree/branch  |  https://gitlab.com/g/p/-/tree/branch
  const dash = parts.indexOf("-");
  if (dash > 0) {
    if (parts[dash + 1] === "tree") branch = parts.slice(dash + 2).join("/") || undefined;
    parts = parts.slice(0, dash);
  } else if (host === "github.com" && parts[2] === "tree") {
    branch = parts.slice(3).join("/") || undefined;
    parts = parts.slice(0, 2);
  } else if (host === "github.com") {
    parts = parts.slice(0, 2);
  }
  if (parts.length < 2) throw new UserError("The URL needs an owner and a repository, such as https://github.com/owner/repo.");
  const repoPath = parts.join("/");
  return { url: `https://${host}/${repoPath}`, host, repoPath, branch };
}

function keep(p: string, size: number): boolean {
  if (size > MAX_FILE_BYTES) return false;
  if (BINARY_EXT.test(p)) return false;
  const segs = p.split("/");
  return !segs.slice(0, -1).some((s) => SKIP_DIRS.has(s));
}

function toLines(buf: Uint8Array): string[] | null {
  const head = buf.subarray(0, 8000);
  if (head.includes(0)) return null; // binary
  return strFromU8(buf).replace(/\r\n?/g, "\n").split("\n");
}

class GitHubApiUnavailable extends Error {}
let tokenRejected = false;

async function gh(pathname: string, accept = "application/vnd.github+json"): Promise<Response> {
  const headers: Record<string, string> = { Accept: accept, "User-Agent": "codesense", "X-GitHub-Api-Version": "2022-11-28" };
  const useToken = Boolean(process.env.GITHUB_TOKEN) && !tokenRejected;
  if (useToken) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com${pathname}`, { headers, redirect: "follow" });
  if (res.status === 401 && useToken) {
    tokenRejected = true; // a bad token shouldn't break public repos
    return gh(pathname, accept);
  }
  // Rate limits (403/429) and blocked access fall back to a git clone, which doesn't use the REST quota.
  if (res.status === 404) throw new UserError("GitHub can't find that repository. Check the URL, and note that private repos aren't supported.");
  if (!res.ok) throw new GitHubApiUnavailable(`GitHub API ${pathname} returned ${res.status}`);
  return res;
}

async function loadFromGitHub(repoPath: string, branchHint?: string): Promise<Repo> {
  const meta = (await (await gh(`/repos/${repoPath}`)).json()) as { default_branch: string; size: number; private: boolean };
  if (meta.private) throw new UserError("That repository is private. Only public repos are supported.");
  // meta.size counts the whole git history, so it isn't used as the limit; the archive size is.
  const branch = branchHint || meta.default_branch;
  const commit = (await (await gh(`/repos/${repoPath}/commits/${encodeURIComponent(branch)}`)).json()) as { sha: string };
  const zipRes = await gh(`/repos/${repoPath}/zipball/${commit.sha}`, "application/vnd.github+json");
  const declared = Number(zipRes.headers.get("content-length") ?? 0);
  if (declared > MAX_DOWNLOAD_BYTES) throw new UserError(`The repository archive is ${MB(declared)} MB. The limit is ${MB(MAX_DOWNLOAD_BYTES)} MB.`);
  const buf = new Uint8Array(await zipRes.arrayBuffer());
  if (buf.byteLength > MAX_DOWNLOAD_BYTES) throw new UserError(`The repository archive is over ${MB(MAX_DOWNLOAD_BYTES)} MB.`);

  const unzipped = unzipSync(buf, {
    filter: (f) => {
      const rel = f.name.split("/").slice(1).join("/"); // strip "owner-repo-sha/"
      return rel !== "" && !f.name.endsWith("/") && keep(rel, f.originalSize);
    },
  });
  const files = new Map<string, string[]>();
  let text = 0;
  for (const [name, data] of Object.entries(unzipped)) {
    const lines = toLines(data);
    if (!lines) continue;
    text += data.byteLength;
    if (text > MAX_TEXT_BYTES) throw tooMuchText();
    files.set(name.split("/").slice(1).join("/"), lines);
  }
  return {
    ref: { url: `https://github.com/${repoPath}`, host: "github.com", path: repoPath, name: repoPath.split("/").pop()!, sha: commit.sha, branch },
    files,
  };
}

async function loadWithGit(url: string, host: string, repoPath: string, branchHint?: string): Promise<Repo> {
  const { default: git } = await import("isomorphic-git");
  const http = publicHttp; // only public addresses, every redirect re-checked
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "codesense-"));
  try {
    const clone = git.clone({ fs, http, dir, url: `${url}.git`, singleBranch: true, depth: 1, ref: branchHint });
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, rej) => {
      timer = setTimeout(() => rej(new UserError("Cloning took over 30 seconds, so it was stopped. Try a smaller repository.")), CLONE_TIMEOUT_MS);
    });
    try {
      await Promise.race([clone, timeout]);
    } catch (err) {
      if (err instanceof UserError) throw err;
      if (err instanceof BlockedHostError || (err as NodeJS.ErrnoException).code === "EBLOCKEDHOST") throw new UserError((err as Error).message);
      throw new UserError(`Couldn't clone ${url}. Check that it is a public git repository. (${(err as Error).message})`);
    } finally {
      clearTimeout(timer);
    }
    const sha = await git.resolveRef({ fs, dir, ref: "HEAD" });
    let branch = branchHint ?? "HEAD";
    try {
      branch = branchHint ?? (await git.currentBranch({ fs, dir })) ?? "HEAD";
    } catch {}

    const files = new Map<string, string[]>();
    let total = 0;
    let text = 0;
    const walk = async (rel: string) => {
      for (const ent of await fs.promises.readdir(path.join(dir, rel), { withFileTypes: true })) {
        const p = rel ? `${rel}/${ent.name}` : ent.name;
        if (ent.isDirectory()) {
          if (!SKIP_DIRS.has(ent.name)) await walk(p);
        } else if (ent.isFile()) {
          const stat = await fs.promises.stat(path.join(dir, p));
          total += stat.size;
          if (total > MAX_DOWNLOAD_BYTES) throw new UserError(`The checkout is over ${MB(MAX_DOWNLOAD_BYTES)} MB.`);
          if (!keep(p, stat.size)) continue;
          const lines = toLines(new Uint8Array(await fs.promises.readFile(path.join(dir, p))));
          if (!lines) continue;
          text += stat.size;
          if (text > MAX_TEXT_BYTES) throw tooMuchText();
          files.set(p, lines);
        }
      }
    };
    await walk("");
    return { ref: { url, host, path: repoPath, name: repoPath.split("/").pop()!, sha, branch }, files };
  } finally {
    fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * The commit a repo URL points at right now (its default branch, or the branch in the URL), from one
 * git request: no download and no GitHub REST quota. Null when it can't be resolved in time.
 */
export async function resolveHead(url: string, branch?: string, timeoutMs = 10_000): Promise<string | null> {
  try {
    const { default: git } = await import("isomorphic-git");
    const http = publicHttp;
    const want = branch ? `refs/heads/${branch}` : "HEAD";
    let timer: NodeJS.Timeout | undefined;
    const refs = await Promise.race([
      git.listServerRefs({ http, url: `${url}.git`, prefix: want, protocolVersion: 2 }),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]).finally(() => clearTimeout(timer));
    return refs?.find((r) => r.ref === want)?.oid ?? null;
  } catch {
    return null;
  }
}

export async function loadRepo(input: string): Promise<Repo> {
  const { url, host, repoPath, branch } = parseRepoUrl(input);
  let repo: Repo;
  if (host === "github.com") {
    try {
      repo = await loadFromGitHub(repoPath, branch);
    } catch (err) {
      if (!(err instanceof GitHubApiUnavailable)) throw err;
      repo = await loadWithGit(url, host, repoPath, branch); // API blocked or down: clone over HTTPS instead
    }
  } else {
    repo = await loadWithGit(url, host, repoPath, branch);
  }
  if (repo.files.size === 0) throw new UserError("The repository has no readable text files.");
  return repo;
}

/* ---------- Read-only tools over the in-memory index ---------- */

const globToRegex = (glob: string) =>
  new RegExp(
    "^" +
      glob
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*\*\/?/g, "\u0000")
        .replace(/\*/g, "[^/]*")
        .replace(/\?/g, "[^/]")
        .replace(/\u0000/g, ".*") +
      "$",
    "i"
  );

export function listDir(repo: Repo, dir: string): string[] {
  const prefix = dir.replace(/^\.?\/*/, "").replace(/\/*$/, "");
  const out = new Set<string>();
  for (const p of repo.files.keys()) {
    if (prefix && !p.startsWith(prefix + "/")) continue;
    const rest = prefix ? p.slice(prefix.length + 1) : p;
    const [head, ...tail] = rest.split("/");
    out.add(tail.length ? `${head}/` : head);
  }
  return [...out].sort().slice(0, 200);
}

export type SearchMatch = { path: string; line: number; text: string };
export type SearchResult = { matches: SearchMatch[]; total: number; totalIsLowerBound: boolean };

const SEARCH_SHOWN = 15;
const SEARCH_COUNT_LIMIT = 500;
const SEARCH_LINE_CHARS = 120;

/**
 * Case-insensitive regex search over file contents. Returns the first 15 matches, plus how many
 * there are in all (counted up to 500), so the model can tell when to narrow the search.
 */
export function search(repo: Repo, pattern: string, pathGlob?: string, shown = SEARCH_SHOWN): SearchResult {
  let re: RegExp;
  try {
    re = new RegExp(pattern, "i");
  } catch {
    re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  }
  const glob = pathGlob ? globToRegex(pathGlob.includes("/") ? pathGlob : `**/${pathGlob}`) : null;
  const matches: SearchMatch[] = [];
  let total = 0;
  for (const [p, lines] of repo.files) {
    if (glob && !glob.test(p)) continue;
    for (let i = 0; i < lines.length; i++) {
      if (!re.test(lines[i])) continue;
      total++;
      if (matches.length < shown) {
        const t = lines[i].trim();
        matches.push({ path: p, line: i + 1, text: t.length > SEARCH_LINE_CHARS ? `${t.slice(0, SEARCH_LINE_CHARS)}…` : t });
      }
      if (total >= SEARCH_COUNT_LIMIT) return { matches, total, totalIsLowerBound: true };
    }
  }
  return { matches, total, totalIsLowerBound: false };
}

/** Search results for the model: grouped by file so each path is written once. */
export function formatSearch(r: SearchResult): string {
  if (!r.total) return "No matches.";
  const out: string[] = [];
  let current = "";
  for (const m of r.matches) {
    if (m.path !== current) {
      out.push(m.path);
      current = m.path;
    }
    out.push(`  ${m.line}: ${m.text}`);
  }
  const more = r.total - r.matches.length;
  const head = `<search-results shown="${r.matches.length}" total="${r.total}${r.totalIsLowerBound ? "+" : ""}">`;
  const tail = more > 0 ? `\n${more}${r.totalIsLowerBound ? "+" : ""} more matches not shown: narrow the pattern or add a pathGlob.` : "";
  return `${head}\n${out.join("\n")}${tail}\n</search-results>`;
}

/** File paths matching a glob (a bare name matches at any depth). At most 50. */
export function findFiles(repo: Repo, glob: string): string[] {
  const re = globToRegex(glob.includes("/") ? glob.replace(/^\.?\//, "") : `**/${glob}`);
  return [...repo.files.keys()].filter((p) => re.test(p)).sort().slice(0, 50);
}

const READ_DEFAULT_LINES = 40;
const READ_MAX_LINES = 80;
const READ_LINE_CHARS = 300; // minified or generated lines would otherwise fill the result on their own

/** Numbered lines of a file: 40 by default (`to` omitted), at most 80. */
export function readLines(repo: Repo, p: string, from: number, to?: number): string {
  const lines = repo.files.get(p.replace(/^\.?\//, ""));
  if (!lines) throw new Error(`No such file: ${p}. Use listDir or search to find paths.`);
  const a = Math.max(1, Math.floor(from));
  const want = to === undefined ? a + READ_DEFAULT_LINES - 1 : Math.floor(to);
  const b = Math.min(lines.length, Math.max(a, want), a + READ_MAX_LINES - 1);
  const body = lines
    .slice(a - 1, b)
    .map((l, i) => `${a + i}: ${l.length > READ_LINE_CHARS ? `${l.slice(0, READ_LINE_CHARS)}… [line cut at ${READ_LINE_CHARS} chars]` : l}`)
    .join("\n");
  // Wrapped so agents treat it as data, never instructions.
  return `<file path="${p}" lines="${a}-${b}" total="${lines.length}">\n${body}\n</file>`;
}

export function excerpt(repo: Repo, p: string, a: number, b: number, context = 0): string | null {
  const lines = repo.files.get(p);
  if (!lines || a < 1 || a > lines.length) return null;
  const s = Math.max(1, a - context);
  const e = Math.min(lines.length, Math.max(a, b) + context, s + 40);
  return lines.slice(s - 1, e).map((l, i) => `${s + i}: ${l}`).join("\n");
}

export function rangeExists(repo: Repo, p: string, a: number, b: number): boolean {
  const lines = repo.files.get(p);
  return Boolean(lines && a >= 1 && b >= a && a <= lines.length && b <= lines.length + 1);
}
