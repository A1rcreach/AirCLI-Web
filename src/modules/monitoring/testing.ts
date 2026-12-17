import type { CheckResult, DiscoveryObject, DiscoveryPending, DiscoveryRun, Finding, MonitorItem, MonitorItems, MonitorSource, ObserveResult, PendingObject, ScanInfo, ScanScope } from "./source";
import { DEFAULT_IGNORE, type ServiceRoot } from "./roots";
import type { FiringAlert, MonitorCatalog, Series, SeriesQuery } from "./series";

/** 测试里的安装根，与全新安装建的那个根（内建、默认）的名字：只是测试数据，前端代码不认任何固定根名 */
export const TEST_ROOT = "/aircreach";
export const TEST_HOME = "services";

export function serviceRoot(p: Partial<ServiceRoot> = {}): ServiceRoot {
  const name = p.name ?? TEST_HOME;
  return { name, path: TEST_ROOT + "/" + name, pattern: "{service}", mode: "managed", monitorDefault: true, ignore: DEFAULT_IGNORE, default: name === TEST_HOME, builtin: name === TEST_HOME, ...p };
}

/** 与后端 domain/monitor 的指标表、默认值一致的采集目录 */
export function monitorCatalog(p: Partial<MonitorCatalog> = {}): MonitorCatalog {
  return {
    metrics: [
      { name: "cpu", unit: "cores", source: "sample", counter: false },
      { name: "memory", unit: "bytes", source: "sample", counter: false },
      { name: "pids", unit: "count", source: "sample", counter: false },
      { name: "io_read", unit: "bytes", source: "sample", counter: true },
      { name: "io_write", unit: "bytes", source: "sample", counter: true },
      { name: "net_rx", unit: "bytes", source: "sample", counter: true },
      { name: "net_tx", unit: "bytes", source: "sample", counter: true },
      { name: "restarts", unit: "count", source: "vitals", counter: true },
      { name: "up", unit: "bool", source: "vitals", counter: false },
      { name: "running", unit: "count", source: "vitals", counter: false },
    ],
    defaultMetrics: ["cpu", "memory", "restarts", "up"],
    aggs: ["avg", "max", "min", "last", "rate"],
    ops: [">", "<"],
    limits: { defaultIntervalSeconds: 60, minIntervalSeconds: 10, maxIntervalSeconds: 3600, defaultRetentionDays: 7, maxRetentionDays: 90, maxAlerts: 16, maxForSeconds: 86400 },
    ...p,
  };
}

export function finding(p: Partial<Finding>): Finding {
  return { id: 1, kind: "world_writable", subject: TEST_ROOT + "/services/web/uploads", detail: "mode 0777", severity: "warning", declared: false, firstSeen: 1_765_000_000, lastSeen: 1_765_500_000, resolvedAt: 0, ...p };
}

export function monitorItem(p: Partial<MonitorItem>): MonitorItem {
  return { path: TEST_ROOT + "/services/web", root: TEST_HOME, group: "", name: "web", category: "service", rule: "R2", services: ["web"], object: "", severity: "", truncated: false, uid: 1000, gid: 1000, mode: 0o755, isDir: true, firstSeen: 1_765_000_000, lastSeen: 1_765_500_000, ...p };
}

export function discoveryObject(p: Partial<DiscoveryObject>): DiscoveryObject {
  return { key: "compose/blog", kind: "project", name: "blog", project: "", anchors: [TEST_ROOT + "/services/blog"], rule: "pending", service: "", reason: "", ...p };
}

export function pendingObject(p: Partial<PendingObject>): PendingObject {
  return { key: "container/grafana", kind: "container", name: "grafana", service: "grafana", outcome: "pending", rule: "", reason: "", status: "running", image: "grafana/grafana-oss:11", members: [], anchors: [], source: "docker", roots: [], stableAt: 0, missingSince: 0, ...p };
}

/** 发现/行为监控替身：findings 按 open 参数过滤；写操作记下调用 */
export function createTestMonitorSource(init: {
  items?: readonly MonitorItem[];
  objects?: readonly DiscoveryObject[];
  lastScan?: ScanInfo | null;
  findings?: Finding[];
  check?: CheckResult;
  observe?: ObserveResult;
  roots?: readonly ServiceRoot[];
  pending?: Partial<DiscoveryPending>;
  run?: DiscoveryRun;
  catalog?: MonitorCatalog;
  /** 时序：按指标给出；查询按 metrics 取出这些序列 */
  series?: readonly Series[];
  alerts?: readonly FiringAlert[];
} = {}): MonitorSource & { calls: string[]; saved: ServiceRoot[][]; scans: ScanScope[]; queries: SeriesQuery[] } {
  const calls: string[] = [];
  const saved: ServiceRoot[][] = [];
  const scans: ScanScope[] = [];
  const queries: SeriesQuery[] = [];
  const scanInfo: ScanInfo = { mode: "full", startedAt: 1_766_000_000, finishedAt: 1_766_000_004, complete: true, entries: 120, findings: 2, error: "", maxDepth: 0, maxEntries: 0, budgetMs: 0 };
  let roots = [...(init.roots ?? [serviceRoot()])];
  const ignored = new Set<string>();
  const pendingItems = () => (init.pending?.items ?? []).map((o) => (ignored.has(o.key) ? { ...o, outcome: "ignored" } : o));
  return {
    calls,
    saved,
    scans,
    queries,
    items: async (): Promise<MonitorItems> => ({ roots, items: init.items ?? [], objects: init.objects ?? [], lastScan: init.lastScan ?? null }),
    findings: async (openOnly) => {
      calls.push("findings " + (openOnly ? "open" : "all"));
      return (init.findings ?? []).filter((f) => !openOnly || !f.resolvedAt);
    },
    scan: async (scope) => {
      calls.push("scan");
      scans.push(scope);
      return { ...scanInfo, mode: scope.all ? "full" : "scoped" };
    },
    check: async (service, windowSeconds) => {
      calls.push("check " + service + " " + (windowSeconds ?? ""));
      return init.check ?? { service, status: "pass", checks: [] };
    },
    observe: async (path) => {
      calls.push("observe " + path);
      return init.observe ?? { path, status: "pass", checks: [] };
    },
    catalog: async () => init.catalog ?? monitorCatalog(),
    query: async (name, q) => {
      calls.push("query " + name + " " + q.agg);
      queries.push(q);
      return { since: 1_766_000_000 - q.lastSeconds, until: 1_766_000_000, series: (init.series ?? []).filter((s) => q.metrics.includes(s.metric)) };
    },
    alerts: async () => init.alerts ?? [],
    roots: async () => roots,
    setRoots: async (next) => {
      calls.push("setRoots");
      roots = [...next];
      saved.push(roots);
      return roots;
    },
    pending: async () => ({ mode: "auto", ready: true, lastRun: 1_766_000_000, ...init.pending, items: pendingItems() }),
    ignore: async (key, unignore) => {
      calls.push((unignore ? "unignore " : "ignore ") + key);
      if (unignore) ignored.delete(key);
      else ignored.add(key);
      return [...ignored];
    },
    runDiscovery: async () => {
      calls.push("run");
      return init.run ?? { mode: "auto", ready: true, registered: [], refreshed: [], removed: [], pending: 0, skipped: 0, errors: [] };
    },
  };
}
