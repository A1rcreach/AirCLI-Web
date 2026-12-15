import type { DecisionRecord, ExecRecord } from "./source";

/** 一次请求：intent 与 result 按 request_id 配对（窗口边缘可能只看到其中一条）。 */
export interface AuditRequest {
  key: string;
  intent?: DecisionRecord;
  result?: DecisionRecord;
  /** 表格里代表这一行的记录（优先 intent） */
  head: DecisionRecord;
}

export type RequestResult = "denied" | "ok" | "dry-run" | "failed" | "pending";

export function pairRequests(records: readonly DecisionRecord[]): AuditRequest[] {
  const byKey = new Map<string, AuditRequest>();
  const order: string[] = [];
  for (const r of records) {
    const key = r.requestId || "seq:" + r.seq;
    let req = byKey.get(key);
    if (!req) {
      req = { key, head: r };
      byKey.set(key, req);
      order.push(key);
    }
    if (r.phase === "intent") {
      req.intent = r;
      req.head = r;
    } else req.result = r;
  }
  // 新的在前
  return order.map((k) => byKey.get(k) as AuditRequest).sort((a, b) => b.head.seq - a.head.seq);
}

export function requestResult(r: AuditRequest): RequestResult {
  if (r.intent?.decision === "deny") return "denied";
  if (!r.result) return "pending";
  if (r.result.outcome === "ok") return "ok";
  if (r.result.outcome === "dry-run") return "dry-run";
  return "failed";
}

/** 入口：web、web:plugin:<id>、cli、cli-remote、oidc；空表示 CTL 自己的后台主体 */
export type Entry = "web" | "plugin" | "cli" | "cli-remote" | "oidc" | "system" | "other";

export function entryOf(via: string): Entry {
  if (via === "") return "system";
  if (via === "web" || via === "cli" || via === "cli-remote" || via === "oidc") return via;
  if (via.startsWith("web:plugin:")) return "plugin";
  return "other";
}

/**
 * 窗口内的本地链检查：每条的 prev_hash 应等于前一条的 hash。只看相邻关系（不重算哈希），
 * 用来在详情里把链画出来、标出断点；权威结论以服务端 verify 为准。
 */
export function chainLinks<T extends { seq: number; prevHash: string; hash: string }>(records: readonly T[]): Map<number, "linked" | "broken" | "edge"> {
  const sorted = [...records].sort((a, b) => a.seq - b.seq);
  const out = new Map<number, "linked" | "broken" | "edge">();
  sorted.forEach((r, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.seq !== r.seq - 1) out.set(r.seq, "edge");
    else out.set(r.seq, prev.hash === r.prevHash ? "linked" : "broken");
  });
  return out;
}

export interface AuditFilter {
  user?: string;
  entry?: Entry;
  result?: RequestResult;
  op?: string;
  q?: string;
  request?: string;
  /** 本地日期 YYYY-MM-DD（含当天） */
  from?: string;
  to?: string;
}

const dayStart = (d: string) => new Date(d + "T00:00:00").getTime() / 1000;

export function filterRequests(rows: readonly AuditRequest[], f: AuditFilter): AuditRequest[] {
  const q = f.q?.toLowerCase();
  const from = f.from ? dayStart(f.from) : null;
  const to = f.to ? dayStart(f.to) + 86400 : null;
  return rows.filter((r) => {
    const h = r.head;
    if (f.user && h.user !== f.user) return false;
    if (f.entry && entryOf(h.via) !== f.entry) return false;
    if (f.result && requestResult(r) !== f.result) return false;
    if (f.op && !h.op.includes(f.op)) return false;
    if (f.request && h.requestId !== f.request) return false;
    if (from !== null && h.ts < from) return false;
    if (to !== null && h.ts >= to) return false;
    if (q && ![h.op, h.user, h.requestId, h.via, r.intent?.reason ?? "", r.result?.code ?? ""].some((s) => s.toLowerCase().includes(q))) return false;
    return true;
  });
}

export function filterExec(rows: readonly ExecRecord[], f: AuditFilter): ExecRecord[] {
  const q = f.q?.toLowerCase();
  const from = f.from ? dayStart(f.from) : null;
  const to = f.to ? dayStart(f.to) + 86400 : null;
  return [...rows]
    .sort((a, b) => b.seq - a.seq)
    .filter((r) => {
      if (f.user && r.user !== f.user) return false;
      if (f.op && !r.op.includes(f.op)) return false;
      if (f.request && r.requestId !== f.request) return false;
      if (f.result === "denied" && r.decision !== "deny") return false;
      if (f.result === "ok" && r.outcome !== "ok") return false;
      if (f.result === "failed" && (r.outcome === "ok" || r.outcome === "" || r.decision === "deny")) return false;
      if (from !== null && r.ts < from) return false;
      if (to !== null && r.ts >= to) return false;
      if (q && ![r.op, r.user, r.requestId, r.opId, r.reason, r.code].some((s) => s.toLowerCase().includes(q))) return false;
      return true;
    });
}

/** list-detail 的选中键：授权层和执行层的序号各自从 1 起，所以带上层。 */
export function auditKey(layer: "authz" | "exec", seq: number): string {
  return layer + ":" + seq;
}

export function parseAuditKey(key: string | null): { layer: "authz" | "exec"; seq: number } | null {
  const m = key ? /^(authz|exec):(\d+)$/.exec(key) : null;
  return m ? { layer: m[1] as "authz" | "exec", seq: Number(m[2]) } : null;
}
