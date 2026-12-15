import type { CtlTransport } from "../../ctl";

/** 授权审计的一条记录（CTL 服务的决定链）：intent 是谁在哪个入口要做什么、裁决和依据；result 是随后的结果。 */
export interface DecisionRecord {
  seq: number;
  ts: number;
  phase: "intent" | "result";
  requestId: string;
  user: string;
  via: string;
  op: string;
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
  op: string;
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

/** 审计数据源：后端只提供“最近 N 条”（audit.authz.list / audit.exec.list 的 limit），过滤在前端做。 */
export interface AuditSource {
  authz(limit: number, signal?: AbortSignal): Promise<readonly DecisionRecord[]>;
  exec(limit: number, signal?: AbortSignal): Promise<readonly ExecRecord[]>;
  verify(layer: "authz" | "exec", signal?: AbortSignal): Promise<ChainCheck>;
}

interface WireDecision { seq: number; ts: number; phase: string; request_id: string; user: string; via: string; op: string; request_sha256: string; decision: string; rule: string; reason: string; reason_code: string; roles: string[] | null; authz_revision: number; outcome: string; code: string; exec_seq: number; prev_hash: string; hash: string }
interface WireExec { seq: number; ts: number; uid: number; pid: number; user: string; op: string; request_sha256: string; decision: string; rule: string; reason: string; outcome: string; code: string; op_id: string; request_id: string; phase: string; prev_hash: string; hash: string }
interface WireVerify { records: number; ok: boolean; bad_seq?: number; head: string; message: string }

export function createCtlAuditSource(transport: CtlTransport): AuditSource {
  return {
    async authz(limit, signal) {
      const { result } = await transport.call<WireDecision[] | null>("audit.authz.list", { limit }, { signal });
      return (result ?? []).map((r) => ({
        seq: r.seq, ts: r.ts, phase: r.phase === "result" ? "result" : "intent", requestId: r.request_id, user: r.user, via: r.via, op: r.op, requestSha: r.request_sha256,
        decision: r.decision, rule: r.rule, reason: r.reason, reasonCode: r.reason_code, roles: r.roles ?? [], authzRevision: r.authz_revision, outcome: r.outcome, code: r.code,
        execSeq: r.exec_seq, prevHash: r.prev_hash, hash: r.hash,
      }));
    },
    async exec(limit, signal) {
      const { result } = await transport.call<WireExec[] | null>("audit.exec.list", { limit }, { signal });
      return (result ?? []).map((r) => ({
        seq: r.seq, ts: r.ts, uid: r.uid, pid: r.pid, user: r.user, op: r.op, requestSha: r.request_sha256, decision: r.decision, rule: r.rule, reason: r.reason,
        outcome: r.outcome, code: r.code, opId: r.op_id, requestId: r.request_id, phase: r.phase, prevHash: r.prev_hash, hash: r.hash,
      }));
    },
    async verify(layer, signal) {
      const { result } = await transport.call<WireVerify>(layer === "authz" ? "audit.authz.verify" : "audit.exec.verify", {}, { signal });
      return { records: result.records, ok: result.ok, badSeq: result.bad_seq ?? 0, head: result.head, message: result.message };
    },
  };
}
