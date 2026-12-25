import type { OpName } from "../../../access";
import type {
  ConfigDiffPlan,
  ConfigHistoryResult,
  ConfigVersionResult,
} from "../../../contract/contract";

export type ConfigDomain = "compose" | "systemd_unit" | "gateway";

/** 一次待提交变更：当前草稿 / 期望声明，或回滚至某个历史版本 */
export type ConfigPreviewRequest =
  | { kind: "current" }
  | { kind: "rollback"; revision: number };

/**
 * 面向过去的只读审计源：只读版本列表与脱敏快照，零事务副作用。
 * 提供 onRequestRollback 时时间线才出现「回滚至此版本」触发器（仅发出意图，由父级拉起预演门禁）；
 * 不提供时为纯粹只读审计（例如 systemd unit）。
 */
export interface ConfigHistorySource {
  domain: ConfigDomain;
  targetLabel: string;
  path?: string;
  /** 作用域键：宿主机、对象或路径变化时重置状态并丢弃过期异步响应 */
  scopeKey: string;
  resource?: string;
  /** 历史列表与快照读权限 op */
  historyOp: OpName;
  fetchHistory(
    params: { before_revision?: number; limit?: number },
    signal?: AbortSignal,
  ): Promise<ConfigHistoryResult>;
  fetchVersion(revision: number, signal?: AbortSignal): Promise<ConfigVersionResult>;
  /** 回滚写权限 op：用于校验「回滚至此版本」触发器是否可用 */
  rollbackOp?: OpName;
  /** 业务层只读原因（如外部已登记 Compose 项目、Podman、机器漂移） */
  rollbackReadOnlyReason?: string;
  onRequestRollback?(revision: number): void;
}

/**
 * 面向未来的事务门禁源：对某一次待提交变更做差量预演，并透传乐观锁参数提交。
 */
export interface ConfigPreviewAdapter {
  domain: ConfigDomain;
  targetLabel: string;
  path?: string;
  scopeKey: string;
  resource?: string;
  /** 预演读权限 op */
  previewOp: OpName;
  /** 应用当前变更写权限 op */
  writeOp: OpName;
  /** 回滚写权限 op（仅支持回滚的域提供；回滚请求的确认按钮按此校验） */
  rollbackOp?: OpName;
  /** 业务层只读原因 */
  readOnlyReason?: string;
  fetchPreview(req: ConfigPreviewRequest, signal?: AbortSignal): Promise<ConfigDiffPlan>;
  /** 提交：必须透传预演返回的 expected_revision / expected_sha256（零基线 0 / "" 原样透传） */
  commit(req: ConfigPreviewRequest, plan: ConfigDiffPlan, note: string): Promise<void>;
  onCommitted?(): void;
}
