import { ITEM_CATEGORIES, type Finding, type ItemCategory, type MonitorItem } from "./source";

/** 后端的发现类别（domain/monitor FindingKind）；未知类别原样显示 */
export const FINDING_KINDS = ["unregistered", "external_dep", "symlink_escape", "world_writable", "owner_mismatch", "path_missing", "unit_outside_registry"] as const;

export interface MonitorSearch {
  /** 默认看发现；items = 受管条目 */
  view?: "items";
  /** 默认只看未解决；all = 含已解决 */
  state?: "all";
  severity?: "warn" | "info";
  kind?: string;
  /** 条目分类，默认 registered */
  category?: Exclude<ItemCategory, "registered">;
  q?: string;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function parseMonitorSearch(raw: Record<string, unknown>): MonitorSearch {
  const out: MonitorSearch = {};
  if (raw.view === "items") out.view = "items";
  if (raw.state === "all") out.state = "all";
  if (raw.severity === "warn" || raw.severity === "info") out.severity = raw.severity;
  const kind = str(raw.kind);
  if (kind) out.kind = kind;
  if (raw.category === "unregistered" || raw.category === "system") out.category = raw.category;
  const q = str(raw.q);
  if (q) out.q = q;
  return out;
}

const SEVERITY_RANK: Record<string, number> = { warn: 0, info: 1 };

/** 未解决在前，警告在前，最近一次看到的在前 */
export function filterFindings(all: readonly Finding[], s: MonitorSearch): Finding[] {
  const q = s.q?.toLowerCase();
  return all
    .filter((f) => (!s.severity || f.severity === s.severity) && (!s.kind || f.kind === s.kind) && (!q || [f.subject, f.detail, f.kind].some((v) => v.toLowerCase().includes(q))))
    .sort((a, b) => Number(Boolean(a.resolvedAt)) - Number(Boolean(b.resolvedAt)) || (SEVERITY_RANK[a.severity] ?? 2) - (SEVERITY_RANK[b.severity] ?? 2) || b.lastSeen - a.lastSeen);
}

export function filterItems(all: readonly MonitorItem[], s: MonitorSearch): MonitorItem[] {
  const q = s.q?.toLowerCase();
  return all.filter((i) => !q || [i.path, i.name, i.service, i.kind].some((v) => v.toLowerCase().includes(q))).sort((a, b) => a.path.localeCompare(b.path));
}

/** 权限位的八进制写法（0755）与符号写法（drwxr-xr-x） */
export function modeText(mode: number, isDir: boolean): string {
  const bits = "rwxrwxrwx".split("").map((c, i) => (mode & (1 << (8 - i)) ? c : "-")).join("");
  return (mode & 0o7777).toString(8).padStart(4, "0") + " " + (isDir ? "d" : "-") + bits;
}

export { ITEM_CATEGORIES };
