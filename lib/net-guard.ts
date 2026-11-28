import dns from "node:dns";
import https from "node:https";
import net from "node:net";
import type { IncomingMessage } from "node:http";

/*
 * Keeps CodeSense from being used to reach internal networks (SSRF). A pasted repo URL is fetched
 * by the server, so:
 *   1. the hostname must look public (no IPs, localhost, single-label or internal names, odd ports), and
 *   2. every connection, including each redirect, must resolve only to public addresses.
 * Check 2 runs inside the socket's DNS lookup, so a hostname that re-resolves to a private address
 * later (DNS rebinding) or a redirect to an internal host is refused at connect time.
 */

export class BlockedHostError extends Error {}

const INTERNAL_SUFFIXES = [".localhost", ".local", ".internal", ".intranet", ".lan", ".home", ".home.arpa", ".corp", ".private", ".test", ".invalid", ".example"];

/** Rejects hostnames that can't be a public git host. Throws BlockedHostError. */
export function assertPublicHostname(hostname: string, port: string) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (net.isIP(host.replace(/^\[|\]$/g, ""))) throw new BlockedHostError("Use the repo's hostname, not an IP address.");
  if (host === "localhost" || !host.includes(".") || INTERNAL_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new BlockedHostError("That host isn't a public git host.");
  }
  if (port && port !== "443") throw new BlockedHostError("Only the standard HTTPS port is supported.");
}

function v4ToInt(ip: string) {
  return ip.split(".").reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
}
const V4_BLOCKED: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];

/** True for addresses on the public internet; false for private, loopback, link-local, reserved and similar ranges. */
export function isPublicAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const n = v4ToInt(ip);
    return !V4_BLOCKED.some(([base, bits]) => (n & (bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0)) >>> 0 === v4ToInt(base));
  }
  if (net.isIPv6(ip)) {
    const a = ip.toLowerCase();
    const mapped = a.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/) ?? a.match(/^64:ff9b::(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPublicAddress(mapped[1]);
    if (a === "::" || a === "::1") return false;
    const first = parseInt(a.split(":")[0] || "0", 16);
    if ((first & 0xfe00) === 0xfc00) return false; // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return false; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return false; // ff00::/8 multicast
    if (a.startsWith("2001:db8:") || a.startsWith("100::")) return false; // documentation, discard
    if (a.startsWith("::ffff:") || a.startsWith("64:ff9b:")) return false; // mapped forms not matched above
    return true;
  }
  return false;
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void;

/** A dns.lookup that refuses non-public results. Used as the socket's lookup for every request. */
export function publicLookup(hostname: string, options: dns.LookupOptions | number | LookupCallback, callback?: LookupCallback) {
  const cb = (typeof options === "function" ? options : callback)!;
  const opts: dns.LookupOptions = typeof options === "object" ? options : {};
  dns.lookup(hostname, { ...opts, all: true }, (err, addresses) => {
    if (err) return cb(err, "");
    const list = addresses as dns.LookupAddress[];
    const blocked = list.find((x) => !isPublicAddress(x.address));
    if (!list.length || blocked) {
      const e = new BlockedHostError(`${hostname} resolves to a non-public address, so it was refused.`) as NodeJS.ErrnoException;
      e.code = "EBLOCKEDHOST";
      return cb(e, "");
    }
    if (opts.all) cb(null, list);
    else cb(null, list[0].address, list[0].family);
  });
}

/*
 * An isomorphic-git HTTP client (same contract as isomorphic-git/http/node) that only connects to
 * public addresses and re-checks every redirect.
 */
type GitHttpRequest = { url: string; method?: string; headers?: Record<string, string>; body?: AsyncIterableIterator<Uint8Array> };
type GitHttpResponse = {
  url: string;
  method?: string;
  statusCode: number;
  statusMessage: string;
  body: AsyncIterableIterator<Uint8Array>;
  headers: Record<string, string>;
};

async function collect(body?: AsyncIterableIterator<Uint8Array>) {
  if (!body) return undefined;
  const parts: Uint8Array[] = [];
  for await (const chunk of body) parts.push(chunk);
  return Buffer.concat(parts);
}

function once(url: URL, method: string, headers: Record<string, string>, body?: Buffer): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method, headers, lookup: publicLookup as never, timeout: 30_000 }, resolve);
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("The git host didn't respond in time")));
    if (body) req.write(body);
    req.end();
  });
}

export const publicHttp = {
  async request({ url, method = "GET", headers = {}, body }: GitHttpRequest): Promise<GitHttpResponse> {
    const payload = await collect(body);
    let target = new URL(url);
    let verb = method;
    for (let hop = 0; hop <= 5; hop++) {
      if (target.protocol !== "https:") throw new BlockedHostError("The git host redirected to a non-HTTPS URL, so it was refused.");
      assertPublicHostname(target.hostname, target.port);
      const res = await once(target, verb, headers, verb === "GET" ? undefined : payload);
      const status = res.statusCode ?? 0;
      if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
        res.resume();
        target = new URL(res.headers.location, target);
        if (status === 303) verb = "GET";
        continue;
      }
      const flat: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) flat[k] = Array.isArray(v) ? v.join(", ") : String(v);
      return { url: target.toString(), method: verb, statusCode: status, statusMessage: res.statusMessage ?? "", body: res[Symbol.asyncIterator]() as AsyncIterableIterator<Uint8Array>, headers: flat };
    }
    throw new BlockedHostError("Too many redirects from the git host.");
  },
};
