import type { Page } from "../../primitive/async";
import type { AuditQuery, AuditSource, ChainCheck, DecisionRecord, ExecRecord } from "./source";

let seq = 0;
/** 测试用记录：只填要关心的字段 */
export function decision(p: Partial<DecisionRecord>): DecisionRecord {
  seq += 1;
  return { seq, ts: 1_700_000_000 + seq, phase: "intent", requestId: "r" + seq, account: "zhu", via: "web", op: "service.list", target: "", requestSha: "", body: "", decision: "allow", rule: "role/member@3", reasonCode: "role", detail: "", roles: [], authzRevision: 1, outcome: "", code: "", execSeq: 0, prevHash: "", hash: "h" + seq, ...p };
}

export function execRecord(p: Partial<ExecRecord>): ExecRecord {
  seq += 1;
  return { seq, ts: 1_700_000_000 + seq, uid: 0, pid: 1, account: "zhu", delegate: "", via: "cli", op: "plan.apply", target: "", requestSha: "", body: "", decision: "allow", rule: "", reasonCode: "", detail: "", outcome: "ok", code: "", opId: "op" + seq, requestId: "r" + seq, phase: "result", prevHash: "", hash: "e" + seq, ...p };
}

/** 服务端的查询语义：新的在前；account 精确，op 以“.”结尾按前缀否则精确，outcome 匹配 decision 或 outcome，target 精确，via 是入口（web 也含 web:<插件>），request_id 精确，since <= ts < until；游标是上一页最后一条的序号 */
function page<T extends { seq: number; ts: number; account: string; op: string; target: string; via: string; requestId: string; decision: string; outcome: string }>(all: readonly T[], q: AuditQuery, cursor: string | null): Page<T> {
  const before = cursor === null ? Infinity : Number(cursor);
  const hits = [...all]
    .sort((a, b) => b.seq - a.seq)
    .filter(
      (r) =>
        r.seq < before &&
        (!q.account || r.account === q.account) &&
        (!q.op || (q.op.endsWith(".") ? r.op.startsWith(q.op) : r.op === q.op)) &&
        (!q.outcome || r.decision === q.outcome || r.outcome === q.outcome) &&
        (!q.target || r.target === q.target) &&
        (!q.via || r.via === q.via || r.via.startsWith(q.via + ":")) &&
        (!q.requestId || r.requestId === q.requestId) &&
        (q.since === undefined || r.ts >= q.since) &&
        (q.until === undefined || r.ts < q.until),
    );
  const items = hits.slice(0, q.limit);
  return { items, next: hits.length > q.limit ? String((items.at(-1) as T).seq) : null };
}

export function createTestAuditSource({ authz = [], exec = [], chain = { records: 0, ok: true, badSeq: 0, head: "", message: "chain intact" } }: { authz?: DecisionRecord[]; exec?: ExecRecord[]; chain?: ChainCheck } = {}): AuditSource & { queries: { layer: "authz" | "exec"; query: AuditQuery; cursor: string | null }[] } {
  const queries: { layer: "authz" | "exec"; query: AuditQuery; cursor: string | null }[] = [];
  return {
    queries,
    authz: async (query, cursor) => {
      queries.push({ layer: "authz", query, cursor });
      return page(authz, query, cursor);
    },
    exec: async (query, cursor) => {
      queries.push({ layer: "exec", query, cursor });
      return page(exec, query, cursor);
    },
    verify: async () => chain,
  };
}
