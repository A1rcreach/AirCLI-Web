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

/** 库存或宿主能力快照应提示可能过期：显式 stale，或节点已离线。 */
export function staleHint(status: string, inventoryStale: boolean, hostCapabilitiesStale = false): boolean {
  return inventoryStale || hostCapabilitiesStale || asNodeStatus(status) === "offline";
}
