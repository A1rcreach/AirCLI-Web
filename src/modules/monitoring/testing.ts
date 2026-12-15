import type { CheckResult, Finding, MonitorItem, MonitorItems, MonitorSource, ScanInfo } from "./source";

export function finding(p: Partial<Finding>): Finding {
  return { id: 1, kind: "world_writable", subject: "/srv/web/uploads", detail: "mode 0777", severity: "warn", declared: false, firstSeen: 1_765_000_000, lastSeen: 1_765_500_000, resolvedAt: 0, ...p };
}

export function monitorItem(p: Partial<MonitorItem>): MonitorItem {
  return { path: "/srv/web", kind: "systemd", name: "web", category: "registered", service: "web", uid: 1000, gid: 1000, mode: 0o755, isDir: true, firstSeen: 1_765_000_000, lastSeen: 1_765_500_000, ...p };
}

/** 监控替身：findings 按 open 参数过滤；scan / check 记下调用 */
export function createTestMonitorSource(init: { items?: Partial<MonitorItems["items"]>; lastScan?: ScanInfo | null; findings?: Finding[]; check?: CheckResult } = {}): MonitorSource & { calls: string[] } {
  const calls: string[] = [];
  const scanInfo: ScanInfo = { mode: "full", startedAt: 1_766_000_000, finishedAt: 1_766_000_004, complete: true, entries: 120, findings: 2, error: "" };
  return {
    calls,
    items: async () => ({ items: { registered: [], unregistered: [], system: [], ...init.items }, lastScan: init.lastScan ?? null }),
    findings: async (openOnly) => {
      calls.push("findings " + (openOnly ? "open" : "all"));
      return (init.findings ?? []).filter((f) => !openOnly || !f.resolvedAt);
    },
    scan: async () => {
      calls.push("scan");
      return scanInfo;
    },
    check: async (service) => {
      calls.push("check " + service);
      return init.check ?? { service, status: "pass", checks: [] };
    },
  };
}
