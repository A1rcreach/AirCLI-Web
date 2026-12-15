import type { AuditFilter, Entry, RequestResult } from "./model";

export const AUDIT_LIMITS = [100, 500, 2000] as const;
export type AuditLimit = (typeof AUDIT_LIMITS)[number];

/** /audit 的搜索参数：层、窗口大小与全部过滤条件；非法值丢弃。 */
export interface AuditSearch extends AuditFilter {
  layer?: "exec";
  limit?: AuditLimit;
}

const ENTRIES: readonly Entry[] = ["web", "plugin", "cli", "cli-remote", "oidc", "system", "other"];
const RESULTS: readonly RequestResult[] = ["denied", "ok", "dry-run", "failed", "pending"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const str = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined);

export function parseAuditSearch(raw: Record<string, unknown>): AuditSearch {
  const out: AuditSearch = {};
  if (raw.layer === "exec") out.layer = "exec";
  const limit = Number(raw.limit);
  if ((AUDIT_LIMITS as readonly number[]).includes(limit)) out.limit = limit as AuditLimit;
  const user = str(raw.user);
  if (user) out.user = user;
  if (ENTRIES.includes(raw.entry as Entry)) out.entry = raw.entry as Entry;
  if (RESULTS.includes(raw.result as RequestResult)) out.result = raw.result as RequestResult;
  for (const k of ["op", "q", "request"] as const) {
    const v = str(raw[k]);
    if (v) out[k] = v;
  }
  for (const k of ["from", "to"] as const) {
    const v = str(raw[k]);
    if (v && DAY.test(v)) out[k] = v;
  }
  return out;
}

export function hasFilter(s: AuditSearch): boolean {
  return Boolean(s.user || s.entry || s.result || s.op || s.q || s.request || s.from || s.to);
}
