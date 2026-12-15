import type { AuditSource, ChainCheck, DecisionRecord, ExecRecord } from "./source";

let seq = 0;
/** 测试用记录：只填要关心的字段 */
export function decision(p: Partial<DecisionRecord>): DecisionRecord {
  seq += 1;
  return { seq, ts: 1_700_000_000 + seq, phase: "intent", requestId: "r" + seq, user: "zhu", via: "web", op: "service.list", requestSha: "", decision: "allow", rule: "role:member", reason: "", reasonCode: "role", roles: [], authzRevision: 1, outcome: "", code: "", execSeq: 0, prevHash: "", hash: "h" + seq, ...p };
}

export function execRecord(p: Partial<ExecRecord>): ExecRecord {
  seq += 1;
  return { seq, ts: 1_700_000_000 + seq, uid: 0, pid: 1, user: "zhu", op: "plan.apply", requestSha: "", decision: "allow", rule: "", reason: "", outcome: "ok", code: "", opId: "op" + seq, requestId: "r" + seq, phase: "result", prevHash: "", hash: "e" + seq, ...p };
}

export function createTestAuditSource({ authz = [], exec = [], chain = { records: 0, ok: true, badSeq: 0, head: "", message: "chain intact" } }: { authz?: DecisionRecord[]; exec?: ExecRecord[]; chain?: ChainCheck } = {}): AuditSource & { limits: number[] } {
  const limits: number[] = [];
  return {
    limits,
    authz: async (limit) => {
      limits.push(limit);
      return authz.slice(-limit);
    },
    exec: async (limit) => exec.slice(-limit),
    verify: async () => chain,
  };
}
