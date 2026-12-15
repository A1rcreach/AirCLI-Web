import type { GatewaySite } from "./source";

/** 网关状态自动重读的间隔（毫秒）：进程崩溃、退避、升级交接都在这个节奏里看到 */
export const STATUS_POLL_MS = 10_000;

export type Phase = "starting" | "running" | "backoff" | "stopped";

export function phaseOf(phase: string): Phase | null {
  return phase === "starting" || phase === "running" || phase === "backoff" || phase === "stopped" ? phase : null;
}

/** "landlock ABI 6" → 6；空串或认不出 → null */
export function sandboxAbi(sandbox: string): number | null {
  const m = /^landlock ABI (\d+)$/.exec(sandbox);
  return m ? Number(m[1]) : null;
}

/** ABI 低于 4 的内核挡不住 TCP bind（监听都由 CTL 传入，bind 只是多余的能力） */
export const ABI_BLOCKS_BIND = 4;

export interface SiteSearch {
  q?: string;
}

export function parseSiteSearch(raw: Record<string, unknown>): SiteSearch {
  const q = typeof raw.q === "string" ? raw.q.trim() : "";
  return q ? { q } : {};
}

export function filterSites(sites: readonly GatewaySite[], search: SiteSearch): GatewaySite[] {
  const q = search.q?.toLowerCase();
  return sites
    .filter((s) => !q || [s.name, s.cert, ...s.hosts, ...s.routes.map((r) => r.path + " " + r.upstream)].some((x) => x.toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** 以下规则与后端 domain/gateway 一致，只为表单即时提示；最终由服务端校验。 */
export const SITE_NAME = /^[a-z0-9][a-z0-9-]{0,62}$/;
export const HOST_NAME = /^(\*\.)?[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
export const ROUTE_PATH = /^\/([a-z0-9._-]+(\/[a-z0-9._-]+)*)?$/;

export function parseHosts(text: string): string[] {
  return [...new Set(text.split(/[\s,]+/).map((h) => h.trim().toLowerCase()).filter(Boolean))];
}

export interface SiteDraft {
  name: string;
  hosts: string;
  cert: string;
  routes: { path: string; upstream: string }[];
}

export function draftOf(site?: GatewaySite): SiteDraft {
  return site
    ? { name: site.name, hosts: site.hosts.join(" "), cert: site.cert, routes: site.routes.map((r) => ({ ...r })) }
    : { name: "", hosts: "", cert: "", routes: [{ path: "/", upstream: "console" }] };
}

export type DraftIssue = "name" | "hosts" | "host" | "routes" | "path" | "pathTwice" | "upstream";

/** 第一个不合规的地方（null = 可以提交） */
export function draftIssue(d: SiteDraft): { issue: DraftIssue; value?: string } | null {
  if (!SITE_NAME.test(d.name)) return { issue: "name" };
  const hosts = parseHosts(d.hosts);
  if (hosts.length === 0 || hosts.length > 16) return { issue: "hosts" };
  const bad = hosts.find((h) => h.length > 253 || !HOST_NAME.test(h));
  if (bad) return { issue: "host", value: bad };
  if (d.routes.length === 0 || d.routes.length > 32) return { issue: "routes" };
  const seen = new Set<string>();
  for (const r of d.routes) {
    if (!ROUTE_PATH.test(r.path)) return { issue: "path", value: r.path };
    if (seen.has(r.path)) return { issue: "pathTwice", value: r.path };
    seen.add(r.path);
    if (!r.upstream.trim()) return { issue: "upstream" };
  }
  return null;
}

export function siteOf(d: SiteDraft): GatewaySite {
  return { name: d.name, hosts: parseHosts(d.hosts), cert: d.cert, routes: d.routes.map((r) => ({ path: r.path, upstream: r.upstream.trim() })) };
}
