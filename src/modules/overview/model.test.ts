import { describe, expect, it } from "vitest";
import type { NodeRecord } from "../nodes/public";
import type { NodeTelemetrySample } from "../../contract/contract";
import { buildHostWallItems, filterHostWall, resolveOverviewHostDirectory } from "./model";

function makeNode(partial: Partial<NodeRecord> & { id: string }): NodeRecord {
  return {
    name: partial.id,
    labels: {},
    status: "online",
    certFp: "",
    joinedAt: 0,
    lastSeen: 0,
    appliedGeneration: 1,
    pendingGeneration: 1,
    inventoryAsOf: 0,
    inventoryStale: false,
    capabilities: [],
    ...partial,
  };
}

const sample = (id: string, cpu = 12): NodeTelemetrySample => ({
  node_id: id, ts: 1, cpu_percent: cpu, load1: 0, load5: 0, load15: 0,
  mem_used_bytes: 1, mem_total_bytes: 4, swap_used_bytes: 0, swap_total_bytes: 0,
  disk_used_bytes: 1, disk_total_bytes: 2, net_rx_bps: 0, net_tx_bps: 0,
  net_rx_total_bytes: 0, net_tx_total_bytes: 0, uptime_sec: 10,
});

const local = { localHostId: "local", localHostName: "本机" };

describe("统一托管主机目录 → 主机墙", () => {
  const nodes: NodeRecord[] = [
    makeNode({ id: "joining-host", name: "joining-host", status: "joining" }),
    makeNode({ id: "edge-fukuoka", name: "edge-fukuoka", status: "offline" }),
    makeNode({ id: "edge-osaka", name: "edge-osaka", status: "online" }),
    makeNode({ id: "tokyo-hub", name: "tokyo-hub", status: "online" }),
  ];
  const cluster = resolveOverviewHostDirectory({ ...local, nodes, hubMode: "on", hubNodeId: "tokyo-hub" });

  it("集群模式目录直接来自 node.list，并标记 Hub 本机", () => {
    expect(cluster.kind).toBe("cluster");
    expect(cluster.entries.filter((e) => e.hub).map((e) => e.id)).toEqual(["tokyo-hub"]);
  });

  it("默认全部视图按「收藏 → 在线 Hub → 在线边缘 → 离线 → 加入中」排序", () => {
    const items = buildHostWallItems({ directory: cluster, telemetry: [], hubFailedServices: 0, favorites: [] });
    expect(items.map((i) => i.id)).toEqual(["tokyo-hub", "edge-osaka", "edge-fukuoka", "joining-host"]);

    const favItems = buildHostWallItems({ directory: cluster, telemetry: [], hubFailedServices: 0, favorites: ["edge-osaka"] });
    expect(favItems[0]?.id).toBe("edge-osaka");
    expect(favItems[1]?.id).toBe("tokyo-hub");
  });

  it("需关注（attention）筛选仍将离线与异常主机排在最前", () => {
    const items = buildHostWallItems({ directory: cluster, telemetry: [], hubFailedServices: 0, favorites: [] });
    const attention = filterHostWall(items, "attention", "");
    expect(attention.map((i) => i.id)).toEqual(["edge-fukuoka", "joining-host"]);
  });

  it("单机模式（hub.mode=off）：目录为本机 local，主机墙渲染在线本机并按 node_id=local 精确匹配遥测样本", () => {
    const dir = resolveOverviewHostDirectory({ ...local, nodes: [], hubMode: "off", hubNodeId: "" });
    expect(dir.kind).toBe("standalone");
    const items = buildHostWallItems({ directory: dir, telemetry: [sample("local", 12)], favorites: [], hubFailedServices: 0 });
    expect(items.map((i) => i.id)).toEqual(["local"]);
    expect(items[0]?.name).toBe("本机");
    expect(items[0]?.online).toBe(true);
    expect(items[0]?.cpuPercent).toBe(12);
  });

  it("单机模式只认 node_id=local 的样本：其它 node_id 的样本不会被当成本机样本", () => {
    const dir = resolveOverviewHostDirectory({ ...local, nodes: [], hubMode: "off", hubNodeId: "" });
    expect(dir.entries[0]?.telemetryNodeId).toBe("local");
    const items = buildHostWallItems({ directory: dir, telemetry: [sample("node-7f3a", 77)], favorites: [], hubFailedServices: 0 });
    expect(items[0]?.telemetry).toBeUndefined();
    expect(items[0]?.cpuPercent).toBeUndefined();
  });

  it("hub.mode 尚未返回（非管理员读不到）且 node.list 为空：同样按 node_id=local 匹配本机样本", () => {
    const dir = resolveOverviewHostDirectory({ ...local, nodes: [], hubMode: undefined, hubNodeId: undefined });
    expect(dir.kind).toBe("standalone");
    const items = buildHostWallItems({ directory: dir, telemetry: [sample("local", 33)], favorites: [], hubFailedServices: 0 });
    expect(items[0]?.cpuPercent).toBe(33);
  });

  it("单机模式没有遥测样本时不伪造百分比", () => {
    const dir = resolveOverviewHostDirectory({ ...local, nodes: [], hubMode: "off" });
    const items = buildHostWallItems({ directory: dir, telemetry: [], favorites: [], hubFailedServices: 0 });
    expect(items[0]?.cpuPercent).toBeUndefined();
  });

  it("集群模式 node.list 为空时目录为空（不凭空补本机）", () => {
    const dir = resolveOverviewHostDirectory({ ...local, nodes: [], hubMode: "on", hubNodeId: "tokyo-hub" });
    expect(buildHostWallItems({ directory: dir, telemetry: [], favorites: [], hubFailedServices: 0 })).toEqual([]);
  });
});
