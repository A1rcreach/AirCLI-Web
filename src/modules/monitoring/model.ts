import { ITEM_CATEGORIES, managedScope, type DiscoveryObject, type Finding, type ItemCategory, type MonitorItem, type PendingObject, type ScanScope } from "./source";
import { ruleText, type FiringAlert } from "./series";

/**
 * 后端的发现类别（domain/monitor FindingKind）；未知类别原样显示。
 * unregistered 是服务根里没有服务登记的目录，layout 是根外的意外条目（只合成一条），stray_listener 是服务之外的监听进程，
 * external_dep 的对象是“<条目> -> <依赖路径>”。
 */
export const FINDING_KINDS = ["unregistered", "layout", "stray_listener", "external_dep", "symlink_escape", "world_writable", "owner_mismatch", "path_missing", "external_unit"] as const;

/** 发现页的视图：默认看发现；items = 目录归属，docker = Docker 自动发现，alerts = 正在触发的指标告警，roots = 服务根 */
export const DISCOVERY_VIEWS = ["findings", "items", "docker", "alerts", "roots"] as const;
export type DiscoveryView = (typeof DISCOVERY_VIEWS)[number];

export interface MonitorSearch {
  view?: Exclude<DiscoveryView, "findings">;
  /** 默认只看未解决；all = 含已解决 */
  state?: "all";
  severity?: "warning" | "info";
  kind?: string;
  /** 条目分类，默认 service */
  category?: Exclude<ItemCategory, "service">;
  /** 只看一个服务根 */
  root?: string;
  q?: string;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function parseMonitorSearch(raw: Record<string, unknown>): MonitorSearch {
  const out: MonitorSearch = {};
  const view = DISCOVERY_VIEWS.find((v) => v !== "findings" && v === raw.view);
  if (view && view !== "findings") out.view = view;
  if (raw.state === "all") out.state = "all";
  if (raw.severity === "warning" || raw.severity === "info") out.severity = raw.severity;
  const kind = str(raw.kind);
  if (kind) out.kind = kind;
  const category = ITEM_CATEGORIES.find((c) => c !== "service" && c === raw.category);
  if (category && category !== "service") out.category = category;
  const root = str(raw.root);
  if (root) out.root = root;
  const q = str(raw.q);
  if (q) out.q = q;
  return out;
}

const SEVERITY_RANK: Record<string, number> = { warning: 0, info: 1 };

/** 未解决在前，警告在前，最近一次看到的在前 */
export function filterFindings(all: readonly Finding[], s: MonitorSearch): Finding[] {
  const q = s.q?.toLowerCase();
  return all
    .filter((f) => (!s.severity || f.severity === s.severity) && (!s.kind || f.kind === s.kind) && (!q || [f.subject, f.detail, f.kind].some((v) => v.toLowerCase().includes(q))))
    .sort((a, b) => Number(Boolean(a.resolvedAt)) - Number(Boolean(b.resolvedAt)) || (SEVERITY_RANK[a.severity] ?? 2) - (SEVERITY_RANK[b.severity] ?? 2) || b.lastSeen - a.lastSeen);
}

/** 当前分类（与服务根）下的条目，按路径排 */
export function filterItems(all: readonly MonitorItem[], s: MonitorSearch): MonitorItem[] {
  const q = s.q?.toLowerCase();
  const category = s.category ?? "service";
  return all
    .filter((i) => i.category === category && (!s.root || i.root === s.root) && (!q || [i.path, i.name, i.group, i.object, ...i.services].some((v) => v.toLowerCase().includes(q))))
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** 每个分类的条目数（只算选中的服务根） */
export function categoryCounts(all: readonly MonitorItem[], root: string | undefined): Record<ItemCategory, number> {
  const out = Object.fromEntries(ITEM_CATEGORIES.map((c) => [c, 0])) as Record<ItemCategory, number>;
  for (const i of all) if ((!root || i.root === root) && (ITEM_CATEGORIES as readonly string[]).includes(i.category)) out[i.category as ItemCategory]++;
  return out;
}

/** 运行时对象：还没被认领的（待确认）在前，再按键排 */
export function sortObjects(all: readonly DiscoveryObject[]): DiscoveryObject[] {
  return [...all].sort((a, b) => Number(Boolean(a.service)) - Number(Boolean(b.service)) || a.key.localeCompare(b.key));
}

/** Docker 自动发现的结果分组顺序：待处理、不能登记、已登记、忽略的 */
export const PENDING_OUTCOMES = ["pending", "skipped", "registered", "ignored"] as const;

export function sortPending(all: readonly PendingObject[]): PendingObject[] {
  const rank = (o: string) => {
    const i = (PENDING_OUTCOMES as readonly string[]).indexOf(o);
    return i < 0 ? PENDING_OUTCOMES.length : i;
  };
  return [...all].sort((a, b) => Number(b.status === "gone") - Number(a.status === "gone") || rank(a.outcome) - rank(b.outcome) || a.key.localeCompare(b.key));
}

/** 对象键（compose/<项目>、container/<名字>）对应的收养来源与对象名：收编时交给收养向导 */
export function adoptRefOf(key: string): { source: "compose" | "container"; ref: string } | null {
  const slash = key.indexOf("/");
  const kind = key.slice(0, slash);
  const ref = key.slice(slash + 1);
  if (slash < 0 || !ref) return null;
  return kind === "compose" ? { source: "compose", ref } : kind === "container" ? { source: "container", ref } : null;
}

/** 权限位的八进制写法（0755）与符号写法（drwxr-xr-x） */
export function modeText(mode: number, isDir: boolean): string {
  const bits = "rwxrwxrwx".split("").map((c, i) => (mode & (1 << (8 - i)) ? c : "-")).join("");
  return (mode & 0o7777).toString(8).padStart(4, "0") + " " + (isDir ? "d" : "-") + bits;
}

export { ITEM_CATEGORIES };

/** 告警按开始越线的时刻排，早的在前（越久越要紧），同时刻按服务与规则 */
export function sortAlerts(all: readonly FiringAlert[]): FiringAlert[] {
  return [...all].sort((a, b) => a.since - b.since || a.service.localeCompare(b.service) || ruleText(a.rule).localeCompare(ruleText(b.rule)));
}

/** 扫描范围的三种选法：受管根（默认）、全部（完整扫描）、自定义（根 / 运行时 / 路径） */
export const SCAN_KINDS = ["managed", "all", "custom"] as const;
export type ScanKind = (typeof SCAN_KINDS)[number];

/** 选法与自定义项 → 要发的范围；自定义什么都不选等于受管根 */
export function scanScopeOf(kind: ScanKind, custom: { roots: readonly string[]; runtimes: readonly string[]; path: string }): ScanScope {
  if (kind === "all") return { ...managedScope(), all: true };
  if (kind === "managed") return managedScope();
  return { all: false, roots: custom.roots, runtimes: custom.runtimes, path: custom.path };
}

/** 自定义范围的问题：路径必须是干净的绝对路径（后端以服务端为准） */
export function scopeProblem(kind: ScanKind, s: ScanScope): "path" | null {
  if (kind !== "custom" || !s.path) return null;
  return /^\/./.test(s.path) && !s.path.includes("//") && !/(^|\/)\.\.?(\/|$)/.test(s.path) ? null : "path";
}
