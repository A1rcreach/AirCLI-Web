import type { AuditOutcome, AuditQuery } from "./source";
import { DEFAULT_AUDIT_LIMIT, type AuditRange, type AuditResultFilter, type AuditSearch } from "./search";

const OUTCOME: Record<AuditResultFilter, AuditOutcome> = { ok: "ok", denied: "deny", failed: "error", "dry-run": "dry-run" };
const RANGE_SECONDS: Record<Exclude<AuditRange, "all">, number> = { "1h": 3600, "24h": 86400, "7d": 7 * 86400, "30d": 30 * 86400 };

/** 本地（或 UTC，随 ui.time_zone）日期 YYYY-MM-DD 的零点，Unix 秒 */
export function dayStart(day: string, zone: "local" | "UTC"): number {
  return (zone === "UTC" ? Date.parse(day + "T00:00:00Z") : new Date(day + "T00:00:00").getTime()) / 1000;
}

/**
 * 地址里的过滤条件 → 服务端查询。选了起止日期以日期为准（to 含当天）；否则按范围预设（没写就用配置项 audit.default_range）
 * 从 now 往回算。now 由调用方在开始读第一页时定下来：游标只对同一组条件有效，翻页期间 since 不能跟着时钟走。
 */
export function auditQuery(search: AuditSearch, { now, defaultRange, zone }: { now: number; defaultRange: Exclude<AuditRange, "all">; zone: "local" | "UTC" }): AuditQuery {
  const q: AuditQuery = { limit: search.limit ?? DEFAULT_AUDIT_LIMIT };
  if (search.account) q.account = search.account;
  if (search.op) q.op = search.op;
  if (search.target) q.target = search.target;
  if (search.entry) q.via = search.entry;
  if (search.request) q.requestId = search.request;
  if (search.result) q.outcome = OUTCOME[search.result];
  if (search.from || search.to) {
    if (search.from) q.since = dayStart(search.from, zone);
    if (search.to) q.until = dayStart(search.to, zone) + 86400;
  } else {
    const range = search.range ?? defaultRange;
    if (range !== "all") q.since = now - RANGE_SECONDS[range];
  }
  return q;
}
