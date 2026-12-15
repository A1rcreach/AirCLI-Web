import type { CtlTransport } from "../../ctl";
import type { Page } from "../../primitive/async";

/** 授权审计的一条记录（CTL 服务的决定链）：intent 是谁在哪个入口要做什么、裁决和依据；result 是随后的结果。 */
export interface DecisionRecord {
  seq: number;
  ts: number;
  phase: "intent" | "result";
  requestId: string;
  user: string;
  via: string;
  op: string;
  /** 请求针对的对象：kind:name；无名对象只有 kind；没有对象为空串 */
  target: string;
  requestSha: string;
  decision: string;
  rule: string;
  reason: string;
  reasonCode: string;
  roles: readonly string[];
  authzRevision: number;
  outcome: string;
  code: string;
  /** 经 plan.apply 落到守护进程执行的变更：对应执行审计的序号（0 表示没有） */
  execSeq: number;
  prevHash: string;
  hash: string;
}

/** 执行审计的一条记录（守护进程实际执行了什么）。 */
export interface ExecRecord {
  seq: number;
  ts: number;
  uid: number;
  pid: number;
  user: string;
  /** 代办的账号（CTL 服务账号替用户做的）；直接办的为空串 */
  delegate: string;
  /** 入口：web、web:plugin:<id>、cli、cli-remote、oidc…… */
  via: string;
  op: string;
  target: string;
  requestSha: string;
  decision: string;
  rule: string;
  reason: string;
  outcome: string;
  code: string;
  opId: string;
  requestId: string;
  phase: string;
  prevHash: string;
  hash: string;
}

/** 整条哈希链的服务端校验结果 */
export interface ChainCheck {
  records: number;
  ok: boolean;
  badSeq: number;
  head: string;
  message: string;
}

/** 服务端的结果过滤：匹配授权层的 decision 或结果的 outcome（deny 只出现在授权层的意图上） */
export type AuditOutcome = "ok" | "deny" | "error" | "dry-run";

/** 过滤条件，两层审计共用；游标只对产生它的这一组条件有效，换条件就从第一页重来。 */
export interface AuditQuery {
  /** 账号，精确匹配 */
  user?: string;
  /** 操作名；以“.”结尾按前缀匹配，否则精确匹配 */
  op?: string;
  outcome?: AuditOutcome;
  /** 对象，精确匹配（kind:name；无名对象只有 kind） */
  target?: string;
  /** 入口；web 也匹配 web:<插件> */
  via?: string;
  requestId?: string;
  /** Unix 秒，含 */
  since?: number;
  /** Unix 秒，不含 */
  until?: number;
  /** 每页条数（1–500） */
  limit: number;
}

/** 审计数据源：过滤和翻页都在服务端（audit.authz.list / audit.exec.list），新的在前。 */
export interface AuditSource {
  authz(query: AuditQuery, cursor: string | null, signal?: AbortSignal): Promise<Page<DecisionRecord>>;
  exec(query: AuditQuery, cursor: string | null, signal?: AbortSignal): Promise<Page<ExecRecord>>;
  verify(layer: "authz" | "exec", signal?: AbortSignal): Promise<ChainCheck>;
}

interface WireDecision { seq: number; ts: number; phase: string; request_id: string; user: string; via: string; op: string; target: string; request_sha256: string; decision: string; rule: string; reason: string; reason_code: string; roles: string[] | null; authz_revision: number; outcome: string; code: string; exec_seq: number; prev_hash: string; hash: string }
interface WireExec { seq: number; ts: number; uid: number; pid: number; user: string; delegate: string; via: string; op: string; target: string; request_sha256: string; decision: string; rule: string; reason: string; outcome: string; code: string; op_id: string; request_id: string; phase: string; prev_hash: string; hash: string }
interface WireList<R> { records: R[] | null; next_cursor?: string }
interface WireVerify { records: number; ok: boolean; bad_seq?: number; head: string; message: string }

const wireQuery = (q: AuditQuery, cursor: string | null) => ({
  ...(q.user ? { subject: q.user } : {}),
  ...(q.op ? { op: q.op } : {}),
  ...(q.outcome ? { outcome: q.outcome } : {}),
  ...(q.target ? { target: q.target } : {}),
  ...(q.via ? { via: q.via } : {}),
  ...(q.requestId ? { request_id: q.requestId } : {}),
  ...(q.since !== undefined ? { since: q.since } : {}),
  ...(q.until !== undefined ? { until: q.until } : {}),
  ...(cursor ? { cursor } : {}),
  limit: q.limit,
});

export function createCtlAuditSource(transport: CtlTransport): AuditSource {
  return {
    async authz(query, cursor, signal) {
      const { result } = await transport.call<WireList<WireDecision>>("audit.authz.list", wireQuery(query, cursor), { signal });
      return {
        items: (result.records ?? []).map((r) => ({
          seq: r.seq, ts: r.ts, phase: r.phase === "result" ? "result" : "intent", requestId: r.request_id, user: r.user, via: r.via, op: r.op, target: r.target, requestSha: r.request_sha256,
          decision: r.decision, rule: r.rule, reason: r.reason, reasonCode: r.reason_code, roles: r.roles ?? [], authzRevision: r.authz_revision, outcome: r.outcome, code: r.code,
          execSeq: r.exec_seq, prevHash: r.prev_hash, hash: r.hash,
        })),
        next: result.next_cursor ?? null,
      };
    },
    async exec(query, cursor, signal) {
      const { result } = await transport.call<WireList<WireExec>>("audit.exec.list", wireQuery(query, cursor), { signal });
      return {
        items: (result.records ?? []).map((r) => ({
          seq: r.seq, ts: r.ts, uid: r.uid, pid: r.pid, user: r.user, delegate: r.delegate, via: r.via, op: r.op, target: r.target, requestSha: r.request_sha256, decision: r.decision, rule: r.rule, reason: r.reason,
          outcome: r.outcome, code: r.code, opId: r.op_id, requestId: r.request_id, phase: r.phase, prevHash: r.prev_hash, hash: r.hash,
        })),
        next: result.next_cursor ?? null,
      };
    },
    async verify(layer, signal) {
      const { result } = await transport.call<WireVerify>(layer === "authz" ? "audit.authz.verify" : "audit.exec.verify", {}, { signal });
      return { records: result.records, ok: result.ok, badSeq: result.bad_seq ?? 0, head: result.head, message: result.message };
    },
  };
}
