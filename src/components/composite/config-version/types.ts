import type { OpName } from "../../../access";
import type {
  ConfigDiffPlan,
  ConfigHistoryResult,
  ConfigVersionResult,
} from "../../../contract/contract";

export type ConfigDomain = "compose" | "systemd_unit" | "gateway";

export type ConfigDrawerTab = "preview" | "history";

export type ConfigPreviewRequest =
  | { kind: "current" }
  | { kind: "rollback"; revision: number };

export interface ConfigVersionAdapter {
  /** 配置域：compose / systemd_unit / gateway */
  domain: ConfigDomain;
  /** 标题中展示的对象名（服务名或网关） */
  targetLabel: string;
  /** 可选文件路径（Compose 文件路径或 unit 名） */
  path?: string;
  /** 作用域键：宿主机、对象或路径变化时重置状态并丢弃过期异步响应 */
  scopeKey: string;
  /** 权限资源名（传给 ActionButton / useAvailability） */
  resource?: string;
  /** 历史列表读权限 op */
  historyOp: OpName;
  /** 预演读权限 op */
  previewOp: OpName;
  /** 应用当前变更写权限 op */
  writeOp?: OpName;
  /** 回滚写权限 op（仅支持回滚的域提供，例如 gateway.rollback 或 service.compose.set） */
  rollbackOp?: OpName;
  /** 业务层只读原因（如外部已登记 Compose 项目不可写） */
  readOnlyReason?: string;
  /** 是否允许在当前视图发起“应用当前变更”预演（Compose 无草稿时可仅查看历史） */
  hasCurrentPreview?: boolean;
  /** 拉取分页版本历史 */
  fetchHistory(
    params: { before_revision?: number; limit?: number },
    signal?: AbortSignal,
  ): Promise<ConfigHistoryResult>;
  /** 拉取指定版本脱敏快照 */
  fetchVersion(revision: number, signal?: AbortSignal): Promise<ConfigVersionResult>;
  /** 拉取当前待提交或指定历史版本的差量预演 */
  fetchPreview(req: ConfigPreviewRequest, signal?: AbortSignal): Promise<ConfigDiffPlan>;
  /** 提交当前变更（必须透传预演返回的 expected_revision / expected_sha256） */
  commitCurrent?(plan: ConfigDiffPlan, note: string): Promise<void>;
  /** 提交回滚至指定版本（仅后端契约支持的域提供，严禁伪造不支持的回滚） */
  commitRollback?(targetRevision: number, plan: ConfigDiffPlan, note: string): Promise<void>;
  /** 成功提交后回调（用于父组件刷新查询或退出编辑态） */
  onCommitted?(): void;
}
