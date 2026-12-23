import type { OpName } from "../control";
import { hasBackendMessage, type BackendText } from "../i18n/backend-text";
import type { ConfirmTier, Effect, FieldSet, ReasonCode } from "../contract/contract";

export type { OpName } from "../control";
export type { ConfirmTier, Effect, ReasonCode };

/** 操作效果（契约 Effect）：read 只读；write 改系统或其记录（要确认档，只读模式拒绝）；self_service 自助操作，只改调用者自己的界面设置或阅读状态（不要确认，只读模式放行）。 */

export function isReasonCode(value: unknown): value is ReasonCode {
  return typeof value === "string" && value !== "" && hasBackendMessage("reason." + value);
}

/** 单个 op 的服务端裁决（access.capabilities / access.check 的条目） */
export interface Verdict {
  allow: boolean;
  reasonCode: ReasonCode | null;
  effect: Effect;
  confirm: ConfirmTier;
}

/** 一次授权快照：同一 authz_revision 下的全部事实 */
export interface Snapshot {
  revision: number;
  /** 最早的临时授权生效/过期时间（unix 秒，0 或 undefined 表示无定时切换） */
  expiresAt?: number;
  account: string;
  roles: readonly string[];
  webReadOnly: boolean;
  /** 键是 op 名（后端快照原样给出） */
  ops: ReadonlyMap<string, Verdict>;
}

export interface Need {
  op: OpName;
  /** 资源名（如 nginx.service）；有资源时走 access.check */
  resource?: string;
  /** 宿主机域请求要跑的节点；与随后真实请求的 X-AirCreach-Node 相同 */
  node?: string;
  /** 被问操作的完整参数（service.create / service.update 带契约） */
  params?: unknown;
}

/** 要说明的判定：缺省是当前账号；管理员可以问别的账号（审计详情用） */
export interface ExplainNeed extends Need {
  account?: string;
}

export interface Explanation {
  allow: boolean;
  /** 规则编号：builtin/<名>、role/<角色>@<版本>、internal/<主体> */
  rule: string;
  reasonCode: string;
  roles: readonly string[];
  /** 裁决允许的字段投影（显式三态 FieldSet） */
  fields?: FieldSet;
  /** 判定过程的逐步记录（后端 trace，文案键与参数） */
  trace: readonly BackendText[];
}

/** 事实来源：唯一实现调用控制服务；测试用替身 */
export interface FactSource {
  snapshot(node?: string): Promise<Snapshot>;
  check(needs: readonly Need[]): Promise<{ revision: number; verdicts: readonly Verdict[] }>;
  explain(need: ExplainNeed): Promise<Explanation>;
  /** 后端返回的 authz_revision 或连接状态变化时回调 */
  watch(listener: (meta: { revision: number | null; online: boolean }) => void): () => void;
}

/** 不可用的原因：判定顺序 未连接（只挡写）→ 只读模式（只挡写）→ 策略 */
export type Cause = { kind: "offline" } | { kind: "read-only" } | { kind: "policy"; code: ReasonCode | null };

export type Availability =
  | { state: "available"; confirm: ConfirmTier; effect: Effect }
  | { state: "pending" }
  | { state: "unavailable"; cause: Cause };

/** 纯函数判定：未连接挡写和自助操作（读用最后快照显示），只读模式只挡写（自助操作放行），其余以服务端裁决为准；没有裁决视为待定。 */
export function evaluate(verdict: Verdict | undefined, ctx: { online: boolean; webReadOnly: boolean }): Availability {
  if (!verdict) return { state: "pending" };
  if (verdict.effect !== "read" && !ctx.online) return { state: "unavailable", cause: { kind: "offline" } };
  if (verdict.effect === "write" && ctx.webReadOnly) return { state: "unavailable", cause: { kind: "read-only" } };
  if (!verdict.allow) return { state: "unavailable", cause: { kind: "policy", code: verdict.reasonCode } };
  return { state: "available", confirm: verdict.confirm, effect: verdict.effect };
}
