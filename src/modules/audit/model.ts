import type { DecisionRecord, ExecRecord } from "./source";

/** 一次请求：intent 与 result 按 request_id 配对（读到的记录里可能只有其中一条：翻页边界、或结果过滤只留下结果）。 */
export interface AuditRequest {
  key: string;
  intent?: DecisionRecord;
  result?: DecisionRecord;
  /** 表格里代表这一行的记录（优先 intent） */
  head: DecisionRecord;
}

export type RequestResult = "denied" | "ok" | "dry-run" | "failed" | "pending";

/** 执行审计一条记录的结果 */
export function execResult(r: ExecRecord): RequestResult {
  if (r.decision === "deny") return "denied";
  if (r.outcome === "ok") return "ok";
  if (r.outcome === "dry-run") return "dry-run";
  return r.outcome ? "failed" : "pending";
}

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
  if (r.intent?.decision === "invalid") return "failed";
  if (!r.result) return "pending";
  if (r.result.outcome === "ok") return "ok";
  if (r.result.outcome === "dry-run") return "dry-run";
  return "failed";
}

/**
 * 已读到的记录里的本地链检查：每条的 prev_hash 应等于前一条的 hash。只看相邻关系（不重算哈希），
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

/** list-detail 的选中键：授权层和执行层的序号各自从 1 起，所以带上层。 */
export function auditKey(layer: "authz" | "exec", seq: number): string {
  return layer + ":" + seq;
}

export function parseAuditKey(key: string | null): { layer: "authz" | "exec"; seq: number } | null {
  const m = key ? /^(authz|exec):(\d+)$/.exec(key) : null;
  return m ? { layer: m[1] as "authz" | "exec", seq: Number(m[2]) } : null;
}
