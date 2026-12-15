export const AUDIT_LIMITS = [100, 200, 500] as const;
export type AuditLimit = (typeof AUDIT_LIMITS)[number];
export const DEFAULT_AUDIT_LIMIT: AuditLimit = 100;

/** 时间范围预设（audit.default_range 的取值加“全部”）；选了起止日期时以日期为准 */
export const AUDIT_RANGES = ["1h", "24h", "7d", "30d", "all"] as const;
export type AuditRange = (typeof AUDIT_RANGES)[number];

/** 结果过滤：服务端按 decision / outcome 匹配（denied → deny，failed → error） */
export const AUDIT_RESULTS = ["ok", "denied", "failed", "dry-run"] as const;
export type AuditResultFilter = (typeof AUDIT_RESULTS)[number];

/** 入口过滤的几个固定取值（审计记录的 via；web 也匹配 web:<插件>）；地址里别的取值（如 web:plugin:x）原样保留 */
export const AUDIT_ENTRIES = ["web", "cli", "remote-cli", "oidc", "system"] as const;

/** /audit 的搜索参数：层、每页条数与服务端过滤条件；非法值丢弃。 */
export interface AuditSearch {
  layer?: "exec";
  limit?: AuditLimit;
  account?: string;
  op?: string;
  /** 对象 kind:name（精确） */
  target?: string;
  /** 入口（via）；web 也含插件 */
  entry?: string;
  /** 请求 ID */
  request?: string;
  result?: AuditResultFilter;
  range?: AuditRange;
  /** 本地日期 YYYY-MM-DD（含当天） */
  from?: string;
  to?: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const str = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined);

export function parseAuditSearch(raw: Record<string, unknown>): AuditSearch {
  const out: AuditSearch = {};
  if (raw.layer === "exec") out.layer = "exec";
  const limit = Number(raw.limit);
  if ((AUDIT_LIMITS as readonly number[]).includes(limit)) out.limit = limit as AuditLimit;
  for (const k of ["account", "op", "target", "entry", "request"] as const) {
    const v = str(raw[k]);
    if (v) out[k] = v;
  }
  if ((AUDIT_RESULTS as readonly unknown[]).includes(raw.result)) out.result = raw.result as AuditResultFilter;
  if ((AUDIT_RANGES as readonly unknown[]).includes(raw.range)) out.range = raw.range as AuditRange;
  for (const k of ["from", "to"] as const) {
    const v = str(raw[k]);
    if (v && DAY.test(v)) out[k] = v;
  }
  return out;
}

export function hasFilter(s: AuditSearch): boolean {
  return Boolean(s.account || s.op || s.target || s.entry || s.request || s.result || s.range || s.from || s.to);
}
