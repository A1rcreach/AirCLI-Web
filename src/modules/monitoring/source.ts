import type { ControlTransport } from "../../control";

/** 受管根目录下被监视的条目（service.discovery.items）。后端时间是毫秒，这里统一换成 Unix 秒。 */
export interface MonitorItem {
  path: string;
  kind: string;
  name: string;
  category: string;
  service: string;
  uid: number;
  gid: number;
  mode: number;
  isDir: boolean;
  firstSeen: number;
  lastSeen: number;
}

export type ItemCategory = "service" | "external" | "system";
export const ITEM_CATEGORIES: readonly ItemCategory[] = ["service", "external", "system"];

export interface ScanInfo {
  mode: string;
  startedAt: number;
  finishedAt: number;
  complete: boolean;
  entries: number;
  findings: number;
  error: string;
  maxDepth: number;
  maxEntries: number;
  budgetMs: number;
}

export interface MonitorItems {
  items: Record<ItemCategory, readonly MonitorItem[]>;
  lastScan: ScanInfo | null;
}

export type FindingSeverity = "warning" | "info" | string;

export interface Finding {
  id: number;
  kind: string;
  subject: string;
  detail: string;
  severity: FindingSeverity;
  /** 服务声明过的（预期内的）情况 */
  declared: boolean;
  firstSeen: number;
  lastSeen: number;
  /** 0 = 仍未解决 */
  resolvedAt: number;
}

export interface CheckResult {
  service: string;
  status: "pass" | "warning" | "fail" | string;
  checks: readonly { name: string; status: string; detail: string }[];
}

export interface ObserveResult {
  path: string;
  status: string;
  checks: readonly { name: string; status: string; detail: string }[];
}

export interface HistoryPoint {
  at: number;
  cpu: number;
  memory: number;
}

export interface DiscoveryConfig {
  directories: readonly string[];
}

export interface MonitorSource {
  items(signal?: AbortSignal): Promise<MonitorItems>;
  findings(openOnly: boolean, signal?: AbortSignal): Promise<readonly Finding[]>;
  /** 立即全量扫描（service.monitor.scan，点击确认） */
  scan(): Promise<ScanInfo>;
  /** 检查一个服务的路径、端口与单元（service.monitor.check，只读） */
  check(service: string, windowSeconds?: number): Promise<CheckResult>;
  /** 对指定路径做一次观察（service.monitor.observe） */
  observe(path: string): Promise<ObserveResult>;
  /** 资源历史点（service.monitor.history） */
  history(name: string, opts?: { since?: number; until?: number; limit?: number }, signal?: AbortSignal): Promise<readonly HistoryPoint[]>;
  discoveryConfig(signal?: AbortSignal): Promise<DiscoveryConfig>;
  setDiscoveryConfig(directories: readonly string[]): Promise<DiscoveryConfig>;
}

interface WireItem {
  path: string;
  kind: string;
  name: string;
  category: string;
  service?: string;
  uid: number;
  gid: number;
  mode: number;
  is_dir: boolean;
  first_seen: number;
  last_seen: number;
}
interface WireScan {
  mode: string;
  started_at: number;
  finished_at: number;
  complete: boolean;
  entries: number;
  findings: number;
  error?: string;
  max_depth?: number;
  max_entries?: number;
  budget_ms?: number;
}
interface WireFinding {
  id: number;
  kind: string;
  subject: string;
  detail: string;
  severity: string;
  declared: boolean;
  first_seen: number;
  last_seen: number;
  resolved_at: number;
}
interface WireCheckItem {
  name: string;
  status: string;
  detail: string;
}

const sec = (ms: number) => (ms ? Math.floor(ms / 1000) : 0);
const toItem = (i: WireItem): MonitorItem => ({
  path: i.path,
  kind: i.kind,
  name: i.name,
  category: i.category,
  service: i.service ?? "",
  uid: i.uid,
  gid: i.gid,
  mode: i.mode,
  isDir: i.is_dir,
  firstSeen: sec(i.first_seen),
  lastSeen: sec(i.last_seen),
});
const toScan = (s: WireScan): ScanInfo => ({
  mode: s.mode,
  startedAt: sec(s.started_at),
  finishedAt: sec(s.finished_at),
  complete: s.complete,
  entries: s.entries,
  findings: s.findings,
  error: s.error ?? "",
  maxDepth: s.max_depth ?? 0,
  maxEntries: s.max_entries ?? 0,
  budgetMs: s.budget_ms ?? 0,
});
const toFinding = (f: WireFinding): Finding => ({
  id: f.id,
  kind: f.kind,
  subject: f.subject,
  detail: f.detail,
  severity: f.severity,
  declared: f.declared,
  firstSeen: sec(f.first_seen),
  lastSeen: sec(f.last_seen),
  resolvedAt: sec(f.resolved_at),
});
const toChecks = (checks: WireCheckItem[] | null | undefined) => checks ?? [];

/** 部署后检查的默认稳定窗口（秒）；与后端默认一致 */
export const DEFAULT_CHECK_WINDOW_SECONDS = 10;

export function createControlMonitorSource(transport: ControlTransport): MonitorSource {
  return {
    async items(signal) {
      const { result } = await transport.call<{
        service: WireItem[] | null;
        external: WireItem[] | null;
        system: WireItem[] | null;
        last_scan?: WireScan | null;
      }>("service.discovery.items", { category: "" }, { signal });
      return {
        items: {
          service: (result.service ?? []).map(toItem),
          external: (result.external ?? []).map(toItem),
          system: (result.system ?? []).map(toItem),
        },
        lastScan: result.last_scan ? toScan(result.last_scan) : null,
      };
    },
    async findings(openOnly, signal) {
      const { result } = await transport.call<{ findings: WireFinding[] | null }>("service.monitor.findings", { open: openOnly }, { signal });
      return (result.findings ?? []).map(toFinding);
    },
    async scan() {
      return toScan((await transport.call<WireScan>("service.monitor.scan", {})).result);
    },
    async check(service, windowSeconds = DEFAULT_CHECK_WINDOW_SECONDS) {
      const { result } = await transport.call<{ service: string; status: string; checks: WireCheckItem[] | null }>("service.monitor.check", {
        name: service,
        window_seconds: windowSeconds,
      });
      return { service: result.service, status: result.status, checks: toChecks(result.checks) };
    },
    async observe(path) {
      const { result } = await transport.call<{ path: string; status: string; checks: WireCheckItem[] | null }>("service.monitor.observe", { path });
      return { path: result.path, status: result.status, checks: toChecks(result.checks) };
    },
    async history(name, opts = {}, signal) {
      const { result } = await transport.call<{
        name: string;
        points: { at: number; cpu: number; memory: number }[] | null;
      }>("service.monitor.history", { name, since: opts.since, until: opts.until, limit: opts.limit }, { signal });
      return (result.points ?? []).map((p) => ({ at: sec(p.at), cpu: p.cpu, memory: p.memory }));
    },
    async discoveryConfig(signal) {
      const { result } = await transport.call<{ directories: string[] | null }>("service.discovery.config.get", {}, { signal });
      return { directories: result.directories ?? [] };
    },
    async setDiscoveryConfig(directories) {
      const { result } = await transport.call<{ directories: string[] | null }>("service.discovery.config.set", { directories: [...directories] });
      return { directories: result.directories ?? [] };
    },
  };
}
