import type { CtlTransport } from "../../ctl";

/** 受管根目录下被监视的条目（monitor.items）。后端时间是毫秒，这里统一换成 Unix 秒。 */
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

export type ItemCategory = "registered" | "unregistered" | "system";
export const ITEM_CATEGORIES: readonly ItemCategory[] = ["registered", "unregistered", "system"];

export interface ScanInfo {
  mode: string;
  startedAt: number;
  finishedAt: number;
  complete: boolean;
  entries: number;
  findings: number;
  error: string;
}

export interface MonitorItems {
  items: Record<ItemCategory, readonly MonitorItem[]>;
  lastScan: ScanInfo | null;
}

export type FindingSeverity = "warn" | "info" | string;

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
  status: "pass" | "warn" | "fail" | string;
  checks: readonly { name: string; status: string; detail: string }[];
}

export interface MonitorSource {
  items(signal?: AbortSignal): Promise<MonitorItems>;
  findings(openOnly: boolean, signal?: AbortSignal): Promise<readonly Finding[]>;
  /** 立即全量扫描（monitor.scan，点击确认） */
  scan(): Promise<ScanInfo>;
  /** 检查一个服务的路径、端口与单元（monitor.check，只读） */
  check(service: string): Promise<CheckResult>;
}

interface WireItem { path: string; kind: string; name: string; category: string; service?: string; uid: number; gid: number; mode: number; is_dir: boolean; first_seen: number; last_seen: number }
interface WireScan { mode: string; started_at: number; finished_at: number; complete: boolean; entries: number; findings: number; error?: string }
interface WireFinding { id: number; kind: string; subject: string; detail: string; severity: string; declared: boolean; first_seen: number; last_seen: number; resolved_at: number }

const sec = (ms: number) => (ms ? Math.floor(ms / 1000) : 0);
const toItem = (i: WireItem): MonitorItem => ({ path: i.path, kind: i.kind, name: i.name, category: i.category, service: i.service ?? "", uid: i.uid, gid: i.gid, mode: i.mode, isDir: i.is_dir, firstSeen: sec(i.first_seen), lastSeen: sec(i.last_seen) });
const toScan = (s: WireScan): ScanInfo => ({ mode: s.mode, startedAt: sec(s.started_at), finishedAt: sec(s.finished_at), complete: s.complete, entries: s.entries, findings: s.findings, error: s.error ?? "" });
const toFinding = (f: WireFinding): Finding => ({ id: f.id, kind: f.kind, subject: f.subject, detail: f.detail, severity: f.severity, declared: f.declared, firstSeen: sec(f.first_seen), lastSeen: sec(f.last_seen), resolvedAt: sec(f.resolved_at) });

export function createCtlMonitorSource(transport: CtlTransport): MonitorSource {
  return {
    async items(signal) {
      const { result } = await transport.call<{ registered: WireItem[] | null; unregistered: WireItem[] | null; system: WireItem[] | null; last_scan?: WireScan | null }>("monitor.items", { category: "" }, { signal });
      return {
        items: { registered: (result.registered ?? []).map(toItem), unregistered: (result.unregistered ?? []).map(toItem), system: (result.system ?? []).map(toItem) },
        lastScan: result.last_scan ? toScan(result.last_scan) : null,
      };
    },
    async findings(openOnly, signal) {
      const { result } = await transport.call<{ findings: WireFinding[] | null }>("monitor.findings", { open: openOnly }, { signal });
      return (result.findings ?? []).map(toFinding);
    },
    async scan() {
      return toScan((await transport.call<WireScan>("monitor.scan", {})).result);
    },
    async check(service) {
      const { result } = await transport.call<{ service: string; status: string; checks: { name: string; status: string; detail: string }[] | null }>("monitor.check", { name: service });
      return { service: result.service, status: result.status, checks: result.checks ?? [] };
    },
  };
}
