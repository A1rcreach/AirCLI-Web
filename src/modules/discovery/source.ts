import type { ControlTransport } from "../../control";
import type {
  DiscoveryObject as WireObject,
  DiscoveryPendingItem as WirePending,
  MonitorCheckItem,
  MonitorFinding,
  MonitorItem as WireItem,
  MonitorScanInfo as WireScan,
  MonitorScanParams,
  ServiceRoot as WireRoot,
} from "../../contract/contract";

export interface DiscoveryServiceRoot {
  name: string;
  path: string;
  pattern: string;
  mode: string;
  monitorDefault: boolean;
  ignore: readonly string[];
  default: boolean;
  builtin: boolean;
}

const toRoot = (r: WireRoot): DiscoveryServiceRoot => ({
  name: r.name,
  path: r.path,
  pattern: r.pattern,
  mode: r.mode,
  monitorDefault: r.monitor_default,
  ignore: r.ignore ?? [],
  default: r.default,
  builtin: r.builtin,
});

export interface MonitorItem {
  path: string;
  root: string;
  group: string;
  name: string;
  category: string;
  rule: string;
  services: readonly string[];
  object: string;
  severity: string;
  truncated: boolean;
  uid: number;
  gid: number;
  mode: number;
  isDir: boolean;
  firstSeen: number;
  lastSeen: number;
}

export const ITEM_CATEGORIES = ["service", "explained", "unregistered", "group", "ignored"] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export interface DiscoveryObject {
  key: string;
  kind: string;
  name: string;
  project: string;
  anchors: readonly string[];
  rule: string;
  service: string;
  reason: string;
}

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

export interface DiscoveryItems {
  roots: readonly DiscoveryServiceRoot[];
  items: readonly MonitorItem[];
  objects: readonly DiscoveryObject[];
  lastScan: ScanInfo | null;
}

export type FindingSeverity = "warning" | "info" | string;

export interface Finding {
  id: number;
  kind: string;
  subject: string;
  detail: string;
  severity: FindingSeverity;
  declared: boolean;
  firstSeen: number;
  lastSeen: number;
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

export interface ScanScope {
  all: boolean;
  roots: readonly string[];
  runtimes: readonly string[];
  path: string;
}

export const managedScope = (): ScanScope => ({ all: false, roots: [], runtimes: [], path: "" });

export const DISCOVERY_MODES = ["auto", "suggest", "off"] as const;
export type DiscoveryMode = (typeof DISCOVERY_MODES)[number];

export interface PendingObject {
  key: string;
  kind: string;
  name: string;
  service: string;
  outcome: string;
  rule: string;
  reason: string;
  status: string;
  image: string;
  members: readonly string[];
  anchors: readonly string[];
  source: string;
  roots: readonly string[];
  stableAt: number;
  missingSince: number;
}

export interface DiscoveryPending {
  mode: string;
  ready: boolean;
  lastRun: number;
  items: readonly PendingObject[];
}

export interface DiscoveryRun {
  mode: string;
  ready: boolean;
  registered: readonly string[];
  refreshed: readonly string[];
  removed: readonly string[];
  pending: number;
  skipped: number;
  errors: readonly string[];
}

export interface DiscoverySource {
  items(signal?: AbortSignal): Promise<DiscoveryItems>;
  findings(openOnly: boolean, signal?: AbortSignal): Promise<readonly Finding[]>;
  scan(scope: ScanScope): Promise<ScanInfo>;
  check(service: string, windowSeconds?: number): Promise<CheckResult>;
  observe(path: string): Promise<ObserveResult>;
  pending(signal?: AbortSignal): Promise<DiscoveryPending>;
  ignore(key: string, unignore: boolean): Promise<readonly string[]>;
  runDiscovery(): Promise<DiscoveryRun>;
}

const sec = (ms: number | undefined) => (ms ? Math.floor(ms / 1000) : 0);
const toItem = (i: WireItem): MonitorItem => ({
  path: i.path,
  root: i.root,
  group: i.group ?? "",
  name: i.name,
  category: i.category,
  rule: i.rule,
  services: i.services ?? [],
  object: i.object ?? "",
  severity: i.severity ?? "",
  truncated: i.truncated ?? false,
  uid: i.uid,
  gid: i.gid,
  mode: i.mode,
  isDir: i.is_dir,
  firstSeen: sec(i.first_seen),
  lastSeen: sec(i.last_seen),
});
const toObject = (o: WireObject): DiscoveryObject => ({
  key: o.key,
  kind: o.kind,
  name: o.name,
  project: o.project ?? "",
  anchors: o.anchors ?? [],
  rule: o.rule,
  service: o.service ?? "",
  reason: o.reason ?? "",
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
const toFinding = (f: MonitorFinding): Finding => ({
  id: f.id,
  kind: f.kind,
  subject: f.subject,
  detail: f.detail ?? "",
  severity: f.severity ?? "warning",
  declared: f.declared ?? false,
  firstSeen: sec(f.first_seen),
  lastSeen: sec(f.last_seen),
  resolvedAt: sec(f.resolved_at),
});
const toCheck = (c: MonitorCheckItem) => ({ name: c.name, status: c.status, detail: c.detail ?? "" });
const toPending = (p: WirePending): PendingObject => ({
  key: p.key,
  kind: p.kind,
  name: p.name,
  service: p.service ?? "",
  outcome: p.outcome,
  rule: p.rule ?? "",
  reason: p.reason ?? "",
  status: p.status ?? "",
  image: p.image ?? "",
  members: p.members ?? [],
  anchors: p.anchors ?? [],
  source: p.source ?? "",
  roots: p.roots ?? [],
  stableAt: p.stable_at ?? 0,
  missingSince: p.missing_since ?? 0,
});

export function createControlDiscoverySource(transport: ControlTransport): DiscoverySource {
  return {
    async items(signal) {
      const r = (await transport.call("service.discovery.items", { category: "", root: "" }, { signal })).result;
      return {
        roots: (r.roots ?? []).map(toRoot),
        items: (r.items ?? []).map(toItem),
        objects: (r.objects ?? []).map(toObject),
        lastScan: r.last_scan ? toScan(r.last_scan) : null,
      };
    },
    async findings(openOnly, signal) {
      const r = (await transport.call("service.monitor.findings", { open: openOnly }, { signal })).result;
      return (r.findings ?? []).map(toFinding);
    },
    async scan(scope) {
      const p: MonitorScanParams = scope.all
        ? { all: true }
        : {
            ...(scope.roots.length ? { roots: [...scope.roots] } : {}),
            ...(scope.runtimes.length ? { runtimes: [...scope.runtimes] } : {}),
            ...(scope.path ? { path: scope.path } : {}),
          };
      return toScan((await transport.call("service.monitor.scan", p)).result);
    },
    async check(service, windowSeconds = 10) {
      const r = (await transport.call("service.monitor.check", { name: service, window_seconds: windowSeconds })).result;
      return { service: r.service, status: r.status, checks: (r.checks ?? []).map(toCheck) };
    },
    async observe(path) {
      const r = (await transport.call("service.monitor.observe", { path })).result;
      return { path: r.path, status: r.status, checks: (r.checks ?? []).map(toCheck) };
    },
    async pending(signal) {
      const r = (await transport.call("service.discovery.pending", {}, { signal })).result;
      return { mode: r.mode, ready: r.ready, lastRun: r.last_run, items: (r.items ?? []).map(toPending) };
    },
    ignore: async (key, unignore) =>
      (await transport.call("service.discovery.ignore", unignore ? { key, unignore: true } : { key })).result.ignored ?? [],
    async runDiscovery() {
      const r = (await transport.call("service.discovery.run", {})).result;
      return {
        mode: r.mode,
        ready: r.ready,
        registered: r.registered ?? [],
        refreshed: r.refreshed ?? [],
        removed: r.removed ?? [],
        pending: r.pending,
        skipped: r.skipped,
        errors: r.errors ?? [],
      };
    },
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    discovery: DiscoverySource;
  }
}
