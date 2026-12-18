import type { ControlTransport } from "../../control";

/** 主机代理的操作健康（system.health，所有登录账号可读）：执行审计的操作数、回滚数、未完成数与哈希链状态 */
export interface Health {
  operations: number;
  failed: number;
  unfinished: number;
  rollbackFailed?: number;
  auditRecords: number;
  /** "ok"，或 "broken at seq N" */
  auditChain: string;
}

export interface OverviewSource {
  health(signal?: AbortSignal): Promise<Health>;
}

export function createControlOverviewSource(transport: ControlTransport): OverviewSource {
  return {
    async health(signal) {
      const { result: r } = await transport.call<{ operations: number; failed: number; unfinished: number; rollback_failed?: number; audit_records: number; audit_chain: string }>("system.health", {}, { signal });
      return { operations: r.operations, failed: r.failed, unfinished: r.unfinished, rollbackFailed: r.rollback_failed, auditRecords: r.audit_records, auditChain: r.audit_chain };
    },
  };
}
