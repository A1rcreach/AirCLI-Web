import type { ConfirmTier } from "../ctl";

/** op 名（与后端契约一致的字符串）；未知 op 由后端答 unknown-op */
export type OpName = string;

/** 操作的效果：read 只读；write 改系统或其记录（要确认档，只读模式拒绝）；self_service 自助操作，只改调用者自己的界面设置或阅读状态（不要确认，只读模式放行）。 */
export type Effect = "read" | "write" | "self_service";

/** 后端 PolicyDecision 的拒绝原因码（policy.ReasonCodes 里账号界面会出现的拒绝词）；每个词在两种语言里都有文案 */
export const DENIAL_CODES = [
  "unknown-op", "class-link-only", "no-account", "not-owner", "no-role", "not-listed", "class-admin-only",
  "no-service-facts", "selector-mismatch", "no-rule", "account-disabled", "account-gone", "unreadable",
] as const;
export type ReasonCode = (typeof DENIAL_CODES)[number];

export function isReasonCode(value: unknown): value is ReasonCode {
  return (DENIAL_CODES as readonly unknown[]).includes(value);
}

/** 单个 op 的服务端裁决（policy.capabilities / policy.check 的条目） */
export interface Verdict {
  allow: boolean;
  reasonCode: ReasonCode | null;
  effect: Effect;
  confirm: ConfirmTier;
}

/** 一次授权快照：同一 authz_revision 下的全部事实 */
export interface Snapshot {
  revision: number;
  account: string;
  roles: readonly string[];
  webReadOnly: boolean;
  ops: ReadonlyMap<OpName, Verdict>;
}

export interface Need {
  op: OpName;
  /** 资源名（如 nginx.service）；有资源时走 policy.check */
  resource?: string;
}

/** 要说明的判定：缺省主体是当前账号；管理员可以问别的账号（审计详情用） */
export interface ExplainNeed extends Need {
  subject?: string;
}

export interface Explanation {
  allow: boolean;
  rule: string;
  reason: string;
  reasonCode: string;
  roles: readonly string[];
  /** 判定过程的逐步记录（后端 trace） */
  trace: readonly string[];
}

/** 事实来源：唯一实现调用 CTL；测试用替身 */
export interface FactSource {
  snapshot(): Promise<Snapshot>;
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
