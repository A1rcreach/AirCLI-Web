/**
 * 统一托管主机目录（Host Directory）：后端 node.list 是全模式（单机 / Spoke / Hub 集群）的唯一真相源。
 *
 * 后端契约：
 * - 单机模式（HubOff）：node.list 直接返回本机一等节点（id: "local"，labels.role: "standalone"，带真实主机名与 OS/架构/标签）；
 * - Spoke 模式（HubOff + enrolled）：node.list 返回本机节点（id: "local"，labels.role: "spoke"）；
 * - Hub 集群模式（HubOn）：node.list 返回本机 Hub 节点（labels.role: "hub"）+ 全部边缘节点。
 *
 * 前端不再凭空合成假本机记录，所有主机列表、切换器、大盘与命令面板统一消费本目录。
 */

import type { ObservedHostCapability } from "./host-meta";

export type HostDirectoryKind = "standalone" | "cluster";

export interface HostDirectoryRecord {
  readonly id: string;
  readonly name: string;
  readonly labels: Readonly<Record<string, string>>;
  readonly status: string;
  readonly inventoryStale: boolean;
  readonly appliedGeneration: number;
  readonly pendingGeneration: number;
  readonly hostCapabilities: readonly ObservedHostCapability[];
  readonly hostCapabilitiesAsOf?: number;
  readonly hostCapabilitiesStale?: boolean;
}

export interface HostDirectoryEntry<R extends HostDirectoryRecord = HostDirectoryRecord> {
  /** 前端路由使用的主机 id（单机本机为 "local"，集群为节点 id） */
  readonly id: string;
  readonly name: string;
  /** 后端遥测样本里的 node_id（与节点 id 一致） */
  readonly telemetryNodeId: string;
  /** 是否为当前控制面所在的本机（单机 local / Spoke local / 集群 Hub 本机） */
  readonly local: boolean;
  /** 仅当角色为 Hub（labels.role === "hub" 或匹配 hubNodeId）时为 true */
  readonly hub: boolean;
  /** 当前控制面作为 Spoke 加入外部 Hub（labels.role === "spoke"） */
  readonly spoke: boolean;
  readonly record: R;
}

export interface HostDirectory<R extends HostDirectoryRecord = HostDirectoryRecord> {
  readonly kind: HostDirectoryKind;
  readonly entries: readonly HostDirectoryEntry<R>[];
}

export interface ResolveHostDirectoryInput<R extends HostDirectoryRecord> {
  /** node.hub.status 的 mode；尚未返回时为 undefined */
  readonly hubMode: string | undefined;
  /** node.hub.status 的 nodeId（集群本机 Hub 的节点 id） */
  readonly hubNodeId: string | undefined;
  readonly nodes: readonly R[];
  readonly localHostId: string;
}

export function resolveHostDirectory<R extends HostDirectoryRecord>(
  input: ResolveHostDirectoryInput<R>,
): HostDirectory<R> {
  const hasHub =
    input.hubMode === "on" ||
    input.nodes.some((n) => n.labels.role === "hub" || Boolean(input.hubNodeId && n.id === input.hubNodeId));
  const kind: HostDirectoryKind = hasHub ? "cluster" : "standalone";

  return {
    kind,
    entries: input.nodes.map((node) => {
      const role = node.labels.role;
      const hub = role === "hub" || Boolean(input.hubNodeId && node.id === input.hubNodeId);
      const spoke = role === "spoke";
      const local = node.id === input.localHostId || hub;
      return {
        id: node.id,
        name: node.name || node.id,
        telemetryNodeId: node.id,
        local,
        hub,
        spoke,
        record: node,
      };
    }),
  };
}

/**
 * 目录项对应的真实遥测样本：按统一契约 node_id 精确匹配，不猜、不造假。
 */
export function telemetryForEntry<S extends { readonly node_id: string }>(
  entry: Pick<HostDirectoryEntry, "telemetryNodeId">,
  samples: readonly S[],
): S | undefined {
  return samples.find((s) => s.node_id === entry.telemetryNodeId);
}

/**
 * 解析当前作用域（nodeId === null 表示本机 / Hub 本机，非空表示远端 Spoke）对应的主机目录项。
 * 与 resolveHostDirectory 的 local 判定保持单一真相源，统一覆盖单机 / Spoke / Hub 集群三种模式。
 */
export function resolveTargetHostEntry<R extends HostDirectoryRecord>(
  directory: HostDirectory<R>,
  nodeId: string | null,
): HostDirectoryEntry<R> | undefined {
  if (nodeId !== null) {
    return directory.entries.find((entry) => entry.id === nodeId);
  }
  return directory.entries.find((entry) => entry.local);
}
