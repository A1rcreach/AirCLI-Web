import { serviceRoot } from "../services/testing";
import type { ServiceRoot } from "../services/public";
import type {
  CheckResult,
  DiscoveryItems,
  DiscoveryObject,
  DiscoveryPending,
  DiscoveryRun,
  DiscoverySource,
  Finding,
  MonitorItem,
  ObserveResult,
  PendingObject,
  ScanInfo,
  ScanScope,
} from "./source";

export const TEST_ROOT = "/aircreach";
export const TEST_HOME = "services";

export const scanInfo = (patch: Partial<ScanInfo> = {}): ScanInfo => ({
  mode: "full",
  startedAt: 1_766_000_000,
  finishedAt: 1_766_000_004,
  complete: true,
  entries: 120,
  findings: 2,
  error: "",
  maxDepth: 0,
  maxEntries: 0,
  budgetMs: 0,
  ...patch,
});

export const finding = (patch: Partial<Finding> = {}): Finding => ({
  id: 1,
  kind: "world_writable",
  subject: TEST_ROOT + "/services/web/uploads",
  detail: "mode 0777",
  severity: "warning",
  declared: false,
  firstSeen: 1_765_000_000,
  lastSeen: 1_765_500_000,
  resolvedAt: 0,
  ...patch,
});

export const monitorItem = (patch: Partial<MonitorItem> = {}): MonitorItem => ({
  path: TEST_ROOT + "/services/web",
  root: TEST_HOME,
  group: "",
  name: "web",
  category: "service",
  rule: "R2",
  services: ["web"],
  object: "",
  severity: "",
  truncated: false,
  uid: 1000,
  gid: 1000,
  mode: 0o755,
  isDir: true,
  firstSeen: 1_765_000_000,
  lastSeen: 1_765_500_000,
  ...patch,
});

export const discoveryObject = (patch: Partial<DiscoveryObject> = {}): DiscoveryObject => ({
  key: "compose/blog",
  kind: "project",
  name: "blog",
  project: "",
  anchors: [TEST_ROOT + "/services/blog"],
  rule: "pending",
  service: "",
  reason: "",
  ...patch,
});

export const pendingObject = (patch: Partial<PendingObject> = {}): PendingObject => ({
  key: "container/grafana",
  kind: "container",
  name: "grafana",
  service: "grafana",
  outcome: "pending",
  rule: "",
  reason: "",
  status: "running",
  image: "grafana/grafana-oss:11",
  members: [],
  anchors: [],
  source: "docker",
  roots: [],
  stableAt: 0,
  missingSince: 0,
  ...patch,
});

export interface TestDiscoverySource extends DiscoverySource {
  readonly calls: string[];
  readonly scans: ScanScope[];
  readonly lastScope: ScanScope | null;
}

export function createTestDiscoverySource(
  init: {
    roots?: readonly ServiceRoot[];
    items?: readonly MonitorItem[];
    objects?: readonly DiscoveryObject[];
    lastScan?: ScanInfo | null;
    findings?: readonly Finding[];
    pending?: Partial<DiscoveryPending>;
    run?: Partial<DiscoveryRun>;
    check?: CheckResult;
    observe?: ObserveResult;
  } = {},
): TestDiscoverySource {
  const calls: string[] = [];
  const scans: ScanScope[] = [];
  const ignored = new Set<string>();
  const roots = [...(init.roots ?? [serviceRoot()])];
  const pendingItems = () => (init.pending?.items ?? []).map((o) => (ignored.has(o.key) ? { ...o, outcome: "ignored" } : o));

  return {
    calls,
    scans,
    get lastScope() {
      return scans[scans.length - 1] ?? null;
    },
    items: async (): Promise<DiscoveryItems> => ({
      roots,
      items: init.items ?? [],
      objects: init.objects ?? [],
      lastScan: init.lastScan ?? null,
    }),
    findings: async (openOnly) => {
      calls.push("findings " + (openOnly ? "open" : "all"));
      return (init.findings ?? []).filter((f) => !openOnly || !f.resolvedAt);
    },
    scan: async (scope) => {
      calls.push("scan");
      scans.push(scope);
      return scanInfo({ mode: scope.all ? "full" : "scoped" });
    },
    check: async (service) => {
      calls.push("check " + service);
      return init.check ?? { service, status: "pass", checks: [] };
    },
    observe: async (path) => {
      calls.push("observe " + path);
      return init.observe ?? { path, status: "pass", checks: [] };
    },
    pending: async () => ({
      mode: "suggest",
      ready: true,
      lastRun: 1_766_000_000,
      ...init.pending,
      items: pendingItems(),
    }),
    ignore: async (key, unignore) => {
      calls.push((unignore ? "unignore " : "ignore ") + key);
      if (unignore) ignored.delete(key);
      else ignored.add(key);
      return [...ignored];
    },
    runDiscovery: async () => {
      calls.push("run");
      return {
        mode: init.pending?.mode ?? "suggest",
        ready: init.pending?.ready ?? true,
        registered: [],
        refreshed: [],
        removed: [],
        pending: pendingItems().filter((i) => i.outcome === "pending").length,
        skipped: 0,
        errors: [],
        ...init.run,
      };
    },
  };
}
