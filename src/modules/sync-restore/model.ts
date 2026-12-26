import { isNonRetryableHttpError } from "../../api/retry";
import type { BadgeTone } from "../../components/base/Badge";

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

/** 任务是否真正成功：自身 succeeded 且每个目标均为 applied */
export function jobReallySucceeded(phase: string, targets: readonly { phase: string }[]): boolean {
  return phase === "succeeded" && targets.length > 0 && targets.every((t) => t.phase === "applied");
}

/** 目标已 staged、可在目标上确认 service.restore */
export function restoreReadyToConfirm(phase: string, targets: readonly { phase: string }[]): boolean {
  if (phase === "succeeded" || phase === "failed" || phase === "cancelled") return false;
  return targets.some((t) => t.phase === "staged");
}

export function isJobTerminal(phase: string): boolean {
  return phase === "succeeded" || phase === "failed" || phase === "cancelled";
}

const JOB_POLL_MS = 3000;

export function jobPollInterval(query: { state: { data?: { phase: string }; status?: string; error?: unknown } }): number | false {
  if (query.state.status === "error" && isNonRetryableHttpError(query.state.error)) return false;
  const phase = query.state.data?.phase;
  return phase !== undefined && isJobTerminal(phase) ? false : JOB_POLL_MS;
}
