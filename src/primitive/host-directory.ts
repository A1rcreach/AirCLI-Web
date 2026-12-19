/**
 * 统一托管主机目录（Host Directory）：单机本机与 Hub 集群节点的唯一领域模型。
 *
 * 后端契约：
 * - node.hub.status 的 mode === "on"（Hub 集群）：node.list 返回本机 Hub + 全部边缘节点；
 * - mode === "off"（单机）：node.list 按设计返回空数组 []，本机不登记进 nodes 表。
 *
 * 因此「受管主机」不能等同于 node.list。本模块把两种形态归一为同一份目录：
 * - 集群：目录 = node.list，路由 id 即节点 id，本机 Hub 标记为 local；
 * - 单机：目录 = [控制面本机]，路由 id 为 LOCAL_HOST_ID（"local"），点击进入 /hosts/local。
 *
 * node.hub.status 为 admin-only：非管理员读不到 mode。由于集群模式下 node.list 必含本机 Hub，
 * 「node.list 为空且 mode 不是 on」即可判定为单机，非管理员同样成立。
 *
 * 所有展示主机列表的地方（首页主机墙、主机切换器等）只消费这里的结果。
 */

export type HostDirectoryKind = "standalone" | "cluster";

export interface HostDirectoryRecord {
  readonly id: string;
  readonly name: string;
  readonly labels: Readonly<Record<string, string>>;
  readonly status: string;
  readonly inventoryStale: boolean;
  readonly appliedGeneration: number;
  readonly pendingGeneration: number;
  readonly capabilities: readonly string[];
}

export interface HostDirectoryEntry<R extends HostDirectoryRecord = HostDirectoryRecord> {
  /** 前端路由使用的主机 id（单机本机为 localHostId） */
  readonly id: string;
  readonly name: string;
  /** 后端遥测样本里的 node_id；单机本机没有登记 id 时为 undefined */
  readonly telemetryNodeId: string | undefined;
  /** 是否为当前控制面所在的本机 */
  readonly local: boolean;
  /** 集群里的 Hub 本机 */
  readonly hub: boolean;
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
  readonly localHostName: string;
}

export function resolveHostDirectory<R extends HostDirectoryRecord>(
  input: ResolveHostDirectoryInput<R> & { readonly localRecord: (id: string, name: string) => R },
): HostDirectory<R> {
  if (input.nodes.length === 0 && input.hubMode !== "on") {
    const record = input.localRecord(input.localHostId, input.localHostName);
    return {
      kind: "standalone",
      entries: [
        {
          id: input.localHostId,
          name: input.localHostName,
          telemetryNodeId: input.hubNodeId || undefined,
          local: true,
          hub: false,
          record,
        },
      ],
    };
  }
  return {
    kind: "cluster",
    entries: input.nodes.map((node) => {
      const hub = Boolean(input.hubNodeId && node.id === input.hubNodeId);
      return {
        id: node.id,
        name: node.name || node.id,
        telemetryNodeId: node.id,
        local: hub,
        hub,
        record: node,
      };
    }),
  };
}

/**
 * 目录项对应的真实遥测样本：
 * - 有登记 node_id 时按 id 精确匹配；
 * - 单机本机没有登记 id 时，仅当全集群只有一条样本才认定为本机样本；否则返回 undefined（不猜、不造假）。
 */
export function telemetryForEntry<S extends { readonly node_id: string }>(
  entry: Pick<HostDirectoryEntry, "telemetryNodeId" | "local">,
  samples: readonly S[],
): S | undefined {
  if (entry.telemetryNodeId) {
    const exact = samples.find((s) => s.node_id === entry.telemetryNodeId);
    if (exact) return exact;
  }
  if (entry.local && entry.telemetryNodeId === undefined && samples.length === 1) return samples[0];
  return undefined;
}
