import type { ControlTransport } from "../../control";
import type { DiscoveryObject as WireObject, DiscoveryPendingItem as WirePending, DiscoveryPendingResult, DiscoveryRunResult, MonitorAlertsResult, MonitorCatalogResult, MonitorItem as WireItem, MonitorItemsResult, MonitorQueryParams, MonitorQueryResult, MonitorScanInfo as WireScan, MonitorScanParams, ServiceRoot as WireRoot } from "../../contract/contract";
import { toRoot, wireRoot, type ServiceRoot } from "./roots";
import { toRule, type FiringAlert, type MonitorCatalog, type SeriesAnswer, type SeriesQuery } from "./series";

/**
 * 服务根下的一个条目及其归属（service.discovery.items，后端 domain/discovery 的判定）。后端时间是毫秒，这里统一换成 Unix 秒。
 * rule 是判定它的规则（R1 忽略、R2 服务目录、R3 被声明路径或锚点覆盖、R4 被未登记的运行时对象解释、R5 无人登记；分组目录是 group）；
 * services 是覆盖它的服务（一个目录可以被几个服务同时覆盖），object 是解释它的运行时对象（compose/<项目> 或 container/<名字>）。
 */
export interface MonitorItem {
  path: string;
  root: string;
  group: string;
  name: string;
  category: string;
  rule: string;
  services: readonly string[];
  object: string;
  /** 未登记的目录：受管根里是 warning，观察根里是 info */
  severity: string;
  /** 扫描在它这里到了深度或条目上限 */
  truncated: boolean;
  uid: number;
  gid: number;
  mode: number;
  isDir: boolean;
  firstSeen: number;
  lastSeen: number;
}

/** 条目的归属分类（后端 domain/monitor Category）：受管（服务目录与被覆盖的）、关联目录（运行时对象解释的）、未登记、分组目录、忽略的 */
export const ITEM_CATEGORIES = ["service", "explained", "unregistered", "group", "ignored"] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

/** 扫描看到的运行时对象（compose 项目、容器或 Kubernetes 工作负载；key 是运行时限定的对象名）及其归属：R6 已被服务认领、R7 是项目的成员、R8 项目被拆开；其余是 pending（待确认） */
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

export interface MonitorItems {
  roots: readonly ServiceRoot[];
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

/**
 * 一次扫描的范围（service.monitor.scan）：什么都不选 = 受管根（默认）；all = 全部根与运行时（full，唯一能让“不见了”关闭发现的扫描）；
 * roots 指定根（任何模式），runtimes 只列这些运行时的对象（空 = 全部），path 只扫一条绝对路径所在的线。除 all 外都是 scoped。
 */
export interface ScanScope {
  all: boolean;
  roots: readonly string[];
  runtimes: readonly string[];
  path: string;
}

export const managedScope = (): ScanScope => ({ all: false, roots: [], runtimes: [], path: "" });

/** Docker 自动发现的模式（设置 discovery.docker.mode）：auto 稳定后自动登记，suggest 只列出，off 什么都不自动做 */
export const DISCOVERY_MODES = ["auto", "suggest", "off"] as const;
export type DiscoveryMode = (typeof DISCOVERY_MODES)[number];

/**
 * Docker 自动发现看到的一个对象及处理结果（service.discovery.pending）：
 * outcome 是 registered（已有服务认领它）、pending（等待登记或等管理员处理）、skipped（不能登记，reason 写原因）、ignored（管理员让发现忽略它）；
 * status 是容器状态，gone 是已登记的对象不见了（missingSince 起）。时间是 Unix 秒。
 */
export interface PendingObject {
  key: string;
  kind: string;
  name: string;
  /** 认领它的服务，或登记时会用的服务名 */
  service: string;
  outcome: string;
  rule: string;
  reason: string;
  status: string;
  image: string;
  members: readonly string[];
  anchors: readonly string[];
  /** 列出它的自动登记源（docker）；对象已不见的登记为空 */
  source: string;
  /** 它的锚点所在的服务根：只用来定位，发现本身不受服务根限制 */
  roots: readonly string[];
  /** 稳定窗口过后才会登记：那一刻；0 是现在就可以 */
  stableAt: number;
  missingSince: number;
}

export interface DiscoveryPending {
  mode: string;
  /** Docker 引擎这次答复了：只有这时才判定对象不见了 */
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

export interface MonitorSource {
  items(signal?: AbortSignal): Promise<MonitorItems>;
  findings(openOnly: boolean, signal?: AbortSignal): Promise<readonly Finding[]>;
  /** 立即扫描（service.monitor.scan，点击确认）：范围见 ScanScope，默认受管根 */
  scan(scope: ScanScope): Promise<ScanInfo>;
  /** 检查一个服务的路径、端口与单元（service.monitor.check，只读） */
  check(service: string, windowSeconds?: number): Promise<CheckResult>;
  /** 对指定路径做一次观察（service.monitor.observe） */
  observe(path: string): Promise<ObserveResult>;
  /** 采集目录（service.monitor.catalog，管理员）：指标、折叠方式、比较符与采集上下限 */
  catalog(signal?: AbortSignal): Promise<MonitorCatalog>;
  /** 一个服务已采集的时序（service.monitor.query，管理员）：页面与告警评估读同一层 */
  query(name: string, q: SeriesQuery, signal?: AbortSignal): Promise<SeriesAnswer>;
  /** 正在触发的告警（service.monitor.alerts，管理员） */
  alerts(signal?: AbortSignal): Promise<readonly FiringAlert[]>;
  /** 服务根（service.discovery.config.get，管理员） */
  roots(signal?: AbortSignal): Promise<readonly ServiceRoot[]>;
  /** 整体替换服务根（service.discovery.config.set）：内建根必须在，只能改它的默认监控与忽略模式 */
  setRoots(roots: readonly ServiceRoot[]): Promise<readonly ServiceRoot[]>;
  /** Docker 自动发现看到的对象（service.discovery.pending） */
  pending(signal?: AbortSignal): Promise<DiscoveryPending>;
  /** 让自动发现忽略一个对象（compose/<项目> 或 container/<名字>），unignore 取消忽略；回答忽略中的全部键 */
  ignore(key: string, unignore: boolean): Promise<readonly string[]>;
  /** 立即执行一次 Docker 自动发现（service.discovery.run） */
  runDiscovery(): Promise<DiscoveryRun>;
}

const sec = (ms: number) => (ms ? Math.floor(ms / 1000) : 0);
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
const toObject = (o: WireObject): DiscoveryObject => ({ key: o.key, kind: o.kind, name: o.name, project: o.project ?? "", anchors: o.anchors ?? [], rule: o.rule, service: o.service ?? "", reason: o.reason ?? "" });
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
const toPending = (p: WirePending): PendingObject => ({
  key: p.key,
  kind: p.kind,
  name: p.name,
  service: p.service,
  outcome: p.outcome,
  rule: p.rule ?? "",
  reason: p.reason ?? "",
  status: p.status,
  image: p.image ?? "",
  members: p.members ?? [],
  anchors: p.anchors ?? [],
  source: p.source ?? "",
  roots: p.roots ?? [],
  stableAt: p.stable_at ?? 0,
  missingSince: p.missing_since ?? 0,
});
const roots = (r: { roots: WireRoot[] | null }) => (r.roots ?? []).map(toRoot);
const wireScope = (s: ScanScope): MonitorScanParams =>
  s.all ? { all: true } : { ...(s.roots.length ? { roots: [...s.roots] } : {}), ...(s.runtimes.length ? { runtimes: [...s.runtimes] } : {}), ...(s.path ? { path: s.path } : {}) };
const toCatalog = (c: MonitorCatalogResult): MonitorCatalog => ({
  metrics: (c.metrics ?? []).map((m) => ({ name: m.name, unit: m.unit, source: m.source, counter: m.counter })),
  defaultMetrics: c.default_metrics ?? [],
  aggs: c.aggs ?? [],
  ops: c.ops ?? [],
  limits: {
    defaultIntervalSeconds: c.limits.default_interval_seconds,
    minIntervalSeconds: c.limits.min_interval_seconds,
    maxIntervalSeconds: c.limits.max_interval_seconds,
    defaultRetentionDays: c.limits.default_retention_days,
    maxRetentionDays: c.limits.max_retention_days,
    maxAlerts: c.limits.max_alerts,
    maxForSeconds: c.limits.max_for_seconds,
  },
});

/** 部署后检查的默认稳定窗口（秒）；与后端默认一致 */
export const DEFAULT_CHECK_WINDOW_SECONDS = 10;

export function createControlMonitorSource(transport: ControlTransport): MonitorSource {
  return {
    async items(signal) {
      const { result } = await transport.call<MonitorItemsResult>("service.discovery.items", { category: "", root: "" }, { signal });
      return { roots: roots(result), items: (result.items ?? []).map(toItem), objects: (result.objects ?? []).map(toObject), lastScan: result.last_scan ? toScan(result.last_scan) : null };
    },
    async findings(openOnly, signal) {
      const { result } = await transport.call<{ findings: WireFinding[] | null }>("service.monitor.findings", { open: openOnly }, { signal });
      return (result.findings ?? []).map(toFinding);
    },
    async scan(scope) {
      return toScan((await transport.call<WireScan>("service.monitor.scan", wireScope(scope))).result);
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
    async catalog(signal) {
      return toCatalog((await transport.call<MonitorCatalogResult>("service.monitor.catalog", {}, { signal })).result);
    },
    async query(name, q, signal) {
      const params: MonitorQueryParams = { name, ...(q.metrics.length ? { metrics: [...q.metrics] } : {}), last_seconds: q.lastSeconds, ...(q.stepSeconds ? { step_seconds: q.stepSeconds } : {}), ...(q.agg ? { agg: q.agg } : {}) };
      const { result } = await transport.call<MonitorQueryResult>("service.monitor.query", params, { signal });
      return { since: sec(result.since), until: sec(result.until), series: (result.series ?? []).map((x) => ({ metric: x.metric, unit: x.unit, points: (x.points ?? []).map((p) => ({ at: sec(p.at), value: p.measure })) })) };
    },
    async alerts(signal) {
      const { result } = await transport.call<MonitorAlertsResult>("service.monitor.alerts", {}, { signal });
      return (result.alerts ?? []).map((a) => ({ service: a.service, rule: toRule(a.rule), measure: a.measure, since: sec(a.since) }));
    },
    async roots(signal) {
      return roots((await transport.call<{ roots: WireRoot[] | null }>("service.discovery.config.get", {}, { signal })).result);
    },
    async setRoots(next) {
      return roots((await transport.call<{ roots: WireRoot[] | null }>("service.discovery.config.set", { roots: next.map(wireRoot) })).result);
    },
    async pending(signal) {
      const { result } = await transport.call<DiscoveryPendingResult>("service.discovery.pending", {}, { signal });
      return { mode: result.mode, ready: result.ready, lastRun: result.last_run, items: (result.items ?? []).map(toPending) };
    },
    async ignore(key, unignore) {
      const { result } = await transport.call<{ ignored: string[] | null }>("service.discovery.ignore", unignore ? { key, unignore: true } : { key });
      return result.ignored ?? [];
    },
    async runDiscovery() {
      const { result } = await transport.call<DiscoveryRunResult>("service.discovery.run", {});
      return { mode: result.mode, ready: result.ready, registered: result.registered ?? [], refreshed: result.refreshed ?? [], removed: result.removed ?? [], pending: result.pending, skipped: result.skipped, errors: result.errors ?? [] };
    },
  };
}
