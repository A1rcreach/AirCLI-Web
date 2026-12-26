/**
 * 主机能力操作预判纯原语（单一真相源）：
 * - 零外部运行时依赖，不反向依赖 api / i18n / modules；
 * - 严格区分三类语义：
 *   1. ready：明确就绪，放行且零噪音；
 *   2. not_installed / stopped / unreachable（且快照未过期）：明确不可用，提前禁用并给出原因键；
 *   3. stale / 未上报该能力：快照过期或尚无观测，不死锁按钮，给出温和提示（服务端执行时现场探测）。
 */

import type { HostDirectoryRecord } from "./host-directory";
import type { ObservedHostCapability } from "./host-meta";

export interface HostCapabilitySnapshot {
  readonly capabilities: readonly ObservedHostCapability[];
  readonly stale: boolean;
  readonly asOf?: number;
}

export type HostCapabilityBlockedState = "not_installed" | "stopped" | "unreachable";

export type HostCapabilityState = "ready" | HostCapabilityBlockedState | "stale" | "unknown";

export type HostCapabilityReasonKey =
  | "nodes.hostCapability.blocked.not_installed"
  | "nodes.hostCapability.blocked.stopped"
  | "nodes.hostCapability.blocked.unreachable"
  | "nodes.hostCapability.hint.stale"
  | "nodes.hostCapability.hint.unknown";

export interface HostCapabilityVerdict {
  readonly kind: string;
  readonly state: HostCapabilityState;
  /** true 仅当服务端给出了明确且未过期的不可用观测（not_installed / stopped / unreachable） */
  readonly blocked: boolean;
  /** true 表示快照已过期或未包含该能力的观测，按钮放行但应给予温和提示 */
  readonly stale: boolean;
  readonly observedState?: string;
  readonly reasonKey?: HostCapabilityReasonKey;
  readonly reasonParams?: { readonly runtime: string };
}

const BLOCKED_REASON_KEY: Readonly<Record<HostCapabilityBlockedState, HostCapabilityReasonKey>> = {
  not_installed: "nodes.hostCapability.blocked.not_installed",
  stopped: "nodes.hostCapability.blocked.stopped",
  unreachable: "nodes.hostCapability.blocked.unreachable",
};

function isBlockedState(state: string): state is HostCapabilityBlockedState {
  return state === "not_installed" || state === "stopped" || state === "unreachable";
}

/** 从目录记录提取能力快照；记录不存在时返回 null（表示尚未加载或无权读取目录）。 */
export function snapshotFromHostRecord(
  record: Pick<HostDirectoryRecord, "hostCapabilities" | "hostCapabilitiesAsOf" | "hostCapabilitiesStale"> | undefined,
): HostCapabilitySnapshot | null {
  if (!record) return null;
  return {
    capabilities: record.hostCapabilities,
    stale: Boolean(record.hostCapabilitiesStale),
    asOf: record.hostCapabilitiesAsOf,
  };
}

/**
 * 依据目标机的服务端 host_capabilities 观测计算某引擎能力的预判结论。
 * - snapshot 为 null/undefined（目录加载中、无 node.list 权限或节点不在目录中）时返回 unknown 且 stale=false，既不误锁也不刷噪音；
 * - snapshot.stale === true 或 asOf <= 0 时一律放行并标 stale=true，避免陈旧缓存死锁操作；
 * - 只有非过期快照明确观测为 not_installed / stopped / unreachable 时才返回 blocked=true。
 */
export function evaluateHostCapability(
  snapshot: HostCapabilitySnapshot | null | undefined,
  kind: string | null | undefined,
): HostCapabilityVerdict {
  const normalizedKind = kind?.trim() ?? "";
  if (!normalizedKind || !snapshot) {
    return { kind: normalizedKind, state: "unknown", blocked: false, stale: false };
  }

  const found = snapshot.capabilities.find((cap) => cap.kind === normalizedKind);
  const snapshotExpired = snapshot.stale || (snapshot.asOf !== undefined && snapshot.asOf <= 0);
  if (snapshotExpired) {
    return {
      kind: normalizedKind,
      state: "stale",
      blocked: false,
      stale: true,
      observedState: found?.state,
      reasonKey: "nodes.hostCapability.hint.stale",
      reasonParams: { runtime: normalizedKind },
    };
  }

  if (!found) {
    return {
      kind: normalizedKind,
      state: "unknown",
      blocked: false,
      stale: true,
      reasonKey: "nodes.hostCapability.hint.unknown",
      reasonParams: { runtime: normalizedKind },
    };
  }

  if (found.state === "ready") {
    return {
      kind: normalizedKind,
      state: "ready",
      blocked: false,
      stale: false,
      observedState: "ready",
    };
  }

  if (isBlockedState(found.state)) {
    return {
      kind: normalizedKind,
      state: found.state,
      blocked: true,
      stale: false,
      observedState: found.state,
      reasonKey: BLOCKED_REASON_KEY[found.state],
      reasonParams: { runtime: normalizedKind },
    };
  }

  return {
    kind: normalizedKind,
    state: "unknown",
    blocked: false,
    stale: true,
    observedState: found.state,
    reasonKey: "nodes.hostCapability.hint.unknown",
    reasonParams: { runtime: normalizedKind },
  };
}
