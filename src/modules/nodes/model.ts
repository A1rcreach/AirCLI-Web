import type { BadgeTone } from "../../components/base/Badge";

/** 节点名录状态（契约 NodeInfo.status） */
export type NodeStatus = "joining" | "online" | "offline" | "revoked";

/** 任务总相位（sync / restore 共用） */
export type JobPhase = "pending" | "preparing" | "prepared" | "committing" | "succeeded" | "failed" | "cancelled";

/** 单目标相位 */
export type TargetPhase = "pending" | "staged" | "applied" | "failed";

export function asNodeStatus(s: string): NodeStatus {
  if (s === "joining" || s === "online" || s === "offline" || s === "revoked") return s;
  return "offline";
}

export function nodeStatusTone(status: NodeStatus): BadgeTone {
  switch (status) {
    case "online":
      return "success";
    case "joining":
      return "info";
    case "offline":
      return "warning";
    case "revoked":
      return "danger";
  }
}

export function jobPhaseTone(phase: string): BadgeTone {
  switch (phase) {
    case "succeeded":
      return "success";
    case "failed":
      return "danger";
    case "cancelled":
      return "neutral";
    case "committing":
    case "preparing":
    case "prepared":
      return "info";
    default:
      return "warning";
  }
}

export function targetPhaseTone(phase: string): BadgeTone {
  switch (phase) {
    case "applied":
      return "success";
    case "failed":
      return "danger";
    case "staged":
      return "info";
    default:
      return "warning";
  }
}

/** 任务是否真正成功：自身 succeeded 且每个目标均为 applied（契约：不是 Hub 单方面记账） */
export function jobReallySucceeded(phase: string, targets: readonly { phase: string }[]): boolean {
  return phase === "succeeded" && targets.length > 0 && targets.every((t) => t.phase === "applied");
}

/** 目标已 staged、可在目标上确认 service.restore */
export function restoreReadyToConfirm(phase: string, targets: readonly { phase: string }[]): boolean {
  if (phase === "succeeded" || phase === "failed" || phase === "cancelled") return false;
  return targets.some((t) => t.phase === "staged");
}

/** 库存快照应提示可能过期：显式 stale，或节点已离线。 */
export function staleHint(status: string, inventoryStale: boolean): boolean {
  return inventoryStale || asNodeStatus(status) === "offline";
}
