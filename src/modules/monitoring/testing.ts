import { BuiltinServiceRoot } from "../../contract/contract";
import type { CheckResult, DiscoveryObject, DiscoveryPending, DiscoveryRun, Finding, MonitorItem, MonitorItems, MonitorSource, ObserveResult, PendingObject, ScanInfo } from "./source";
import { DEFAULT_IGNORE, type ServiceRoot } from "./roots";

/** 测试里的安装根与内建根 */
export const TEST_ROOT = "/aircreach";

export function serviceRoot(p: Partial<ServiceRoot> = {}): ServiceRoot {
  const name = p.name ?? BuiltinServiceRoot;
  return { name, path: TEST_ROOT + "/" + name, pattern: "{service}", mode: "managed", monitorDefault: true, ignore: DEFAULT_IGNORE, builtin: name === BuiltinServiceRoot, ...p };
}

export function finding(p: Partial<Finding>): Finding {
  return { id: 1, kind: "world_writable", subject: TEST_ROOT + "/services/web/uploads", detail: "mode 0777", severity: "warning", declared: false, firstSeen: 1_765_000_000, lastSeen: 1_765_500_000, resolvedAt: 0, ...p };
}

export function monitorItem(p: Partial<MonitorItem>): MonitorItem {
  return { path: TEST_ROOT + "/services/web", root: BuiltinServiceRoot, group: "", name: "web", category: "service", rule: "R2", services: ["web"], object: "", severity: "", truncated: false, uid: 1000, gid: 1000, mode: 0o755, isDir: true, firstSeen: 1_765_000_000, lastSeen: 1_765_500_000, ...p };
}

export function discoveryObject(p: Partial<DiscoveryObject>): DiscoveryObject {
  return { key: "compose/blog", kind: "project", name: "blog", project: "", anchors: [TEST_ROOT + "/services/blog"], rule: "pending", service: "", reason: "", ...p };
}

export function pendingObject(p: Partial<PendingObject>): PendingObject {
  return { key: "container/grafana", kind: "container", name: "grafana", service: "grafana", outcome: "pending", rule: "", reason: "", status: "running", image: "grafana/grafana-oss:11", members: [], anchors: [], stableAt: 0, missingSince: 0, ...p };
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
  history?: { at: number; cpu: number; memory: number }[];
} = {}): MonitorSource & { calls: string[]; saved: ServiceRoot[][] } {
  const calls: string[] = [];
  const saved: ServiceRoot[][] = [];
  const scanInfo: ScanInfo = { mode: "full", startedAt: 1_766_000_000, finishedAt: 1_766_000_004, complete: true, entries: 120, findings: 2, error: "", maxDepth: 0, maxEntries: 0, budgetMs: 0 };
  let roots = [...(init.roots ?? [serviceRoot()])];
  const ignored = new Set<string>();
  const pendingItems = () => (init.pending?.items ?? []).map((o) => (ignored.has(o.key) ? { ...o, outcome: "ignored" } : o));
  return {
    calls,
    saved,
    items: async (): Promise<MonitorItems> => ({ roots, items: init.items ?? [], objects: init.objects ?? [], lastScan: init.lastScan ?? null }),
    findings: async (openOnly) => {
      calls.push("findings " + (openOnly ? "open" : "all"));
      return (init.findings ?? []).filter((f) => !openOnly || !f.resolvedAt);
    },
    scan: async () => {
      calls.push("scan");
      return scanInfo;
    },
    check: async (service, windowSeconds) => {
      calls.push("check " + service + " " + (windowSeconds ?? ""));
      return init.check ?? { service, status: "pass", checks: [] };
    },
    observe: async (path) => {
      calls.push("observe " + path);
      return init.observe ?? { path, status: "pass", checks: [] };
    },
    history: async (name) => {
      calls.push("history " + name);
      return init.history ?? [];
    },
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
