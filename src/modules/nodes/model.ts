import { isNonRetryableHttpError } from "../../api/retry";
import type { BadgeTone } from "../../components/base/Badge";

/** 节点名录状态（契约 NodeInfo.status） */
export type NodeStatus = "joining" | "online" | "offline" | "revoked";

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

/** 库存或宿主能力快照应提示可能过期：显式 stale，或节点已离线。 */
export function staleHint(status: string, inventoryStale: boolean, hostCapabilitiesStale = false): boolean {
  return inventoryStale || hostCapabilitiesStale || asNodeStatus(status) === "offline";
}

/** 任务进入终态（succeeded / failed / cancelled）后不再变化；prepared 等 restore 确认仍可能推进，继续轮询 */
export function isJobTerminal(phase: string): boolean {
  return phase === "succeeded" || phase === "failed" || phase === "cancelled";
}

const JOB_POLL_MS = 3000;

/**
 * 任务详情的轮询间隔：未结束（或尚未取到）时每 3 秒，进入终态后停止。
 * 最近一次读取以不可重试的 HTTP 错误失败（如 401 / 403 / 404 / 501）时也停止：再轮询只会重复同一个确定性失败；
 * 408 / 429 / 5xx 等短暂失败仍继续轮询。
 */
export function jobPollInterval(query: { state: { data?: { phase: string }; status?: string; error?: unknown } }): number | false {
  if (query.state.status === "error" && isNonRetryableHttpError(query.state.error)) return false;
  const phase = query.state.data?.phase;
  return phase !== undefined && isJobTerminal(phase) ? false : JOB_POLL_MS;
}
