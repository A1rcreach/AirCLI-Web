import { describe, expect, it } from "vitest";
import type { NodeRecord } from "../fleet/public";
import type { NodeTelemetrySnapshot } from "../../contract/contract";
import { buildHostWallItems, filterHostWall, resolveOverviewHostDirectory } from "./model";

/** 构造「展示用健康」主机：stale 标志默认 false（与 inventoryStale 一致）。
 * 真实 API 在 asOf=0（从未上报）时会把 inventory/hostCapabilities 都标 stale；
 * 需关注语义见下方专门用例，不要靠把默认改成 true 来让排序用例误伤。 */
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
    hostCapabilities: [],
    hostCapabilitiesAsOf: 0,
    hostCapabilitiesStale: false,
    ...partial,
  };
}

const sample = (id: string, cpu = 12): NodeTelemetrySnapshot => ({
  node_id: id, ts: 1, online: true, cpu_percent: cpu, load1: 0.42, load5: 0.3, load15: 0.2,
  mem_used_bytes: 1, mem_total_bytes: 4, swap_used_bytes: 0, swap_total_bytes: 0,
  disk_used_bytes: 1, disk_total_bytes: 2, net_rx_bps: 0, net_tx_bps: 0,
  net_rx_total_bytes: 0, net_tx_total_bytes: 0, uptime_sec: 10,
});

const local = { localHostId: "local" };

describe("统一托管主机目录 → 主机墙", () => {
  const nodes: NodeRecord[] = [
    makeNode({ id: "joining-host", name: "joining-host", status: "joining" }),
    makeNode({ id: "edge-fukuoka", name: "edge-fukuoka", status: "offline" }),
    makeNode({ id: "edge-osaka", name: "edge-osaka", status: "online" }),
    makeNode({ id: "tokyo-hub", name: "tokyo-hub", status: "online", labels: { role: "hub" } }),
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

  it("宿主能力快照过期（含从未上报 asOf=0→stale）单独也会进入需关注，语义与库存过期对齐", () => {
    const neverReported = makeNode({
      id: "edge-caps-stale",
      name: "edge-caps-stale",
      status: "online",
      hostCapabilitiesAsOf: 0,
      hostCapabilitiesStale: true,
    });
    const dir = resolveOverviewHostDirectory({
      ...local,
      nodes: [neverReported, makeNode({ id: "edge-ok", name: "edge-ok", status: "online" })],
      hubMode: "on",
      hubNodeId: "edge-ok",
    });
    const items = buildHostWallItems({ directory: dir, telemetry: [], hubFailedServices: 0, favorites: [] });
    const attention = filterHostWall(items, "attention", "");
    expect(attention.map((i) => i.id)).toEqual(["edge-caps-stale"]);
    expect(items.find((i) => i.id === "edge-caps-stale")?.attentionReason).toBe("stale");
  });

  it("单机模式（hub.mode=off）：直接消费 node.list 本机一等节点，真实主机名与非 Hub 角色准确无误", () => {
    const standaloneNode = makeNode({
      id: "local",
      name: "aircreach-tokyo-server",
      labels: { role: "standalone", os: "Ubuntu 24.04", arch: "arm64" },
    });
    const dir = resolveOverviewHostDirectory({ ...local, nodes: [standaloneNode], hubMode: "off", hubNodeId: "" });
    expect(dir.kind).toBe("standalone");
    const items = buildHostWallItems({ directory: dir, telemetry: [sample("local", 12)], favorites: [], hubFailedServices: 0 });
    expect(items.map((i) => i.id)).toEqual(["local"]);
    expect(items[0]?.name).toBe("aircreach-tokyo-server");
    expect(items[0]?.online).toBe(true);
    expect(items[0]?.isLocal).toBe(true);
    expect(items[0]?.isHub).toBe(false);
    expect(items[0]?.isSpoke).toBe(false);
    expect(items[0]?.cpuPercent).toBe(12);
    expect(items[0]?.meta.region?.key).toBe("jp-tokyo");
    expect(items[0]?.meta.os).toEqual({ distro: "ubuntu", label: "Ubuntu 24.04", version: "24.04", arch: "arm64" });
  });

  it("单机模式只认 node_id=local 的样本：其它 node_id 的样本不会被当成本机样本", () => {
    const standaloneNode = makeNode({ id: "local", name: "aircreach-tokyo-server", labels: { role: "standalone" } });
    const dir = resolveOverviewHostDirectory({ ...local, nodes: [standaloneNode], hubMode: "off", hubNodeId: "" });
    expect(dir.entries[0]?.telemetryNodeId).toBe("local");
    const items = buildHostWallItems({ directory: dir, telemetry: [sample("node-7f3a", 77)], favorites: [], hubFailedServices: 0 });
    expect(items[0]?.telemetry).toBeUndefined();
    expect(items[0]?.cpuPercent).toBeUndefined();
  });

  it("Spoke 模式（labels.role=spoke）：准确标记 isSpoke=true、isHub=false", () => {
    const spokeNode = makeNode({ id: "local", name: "edge-tokyo-01", labels: { role: "spoke", os: "Debian 12", arch: "amd64" } });
    const dir = resolveOverviewHostDirectory({ ...local, nodes: [spokeNode], hubMode: "off", hubNodeId: "" });
    const items = buildHostWallItems({ directory: dir, telemetry: [], favorites: [], hubFailedServices: 0 });
    expect(items[0]?.isLocal).toBe(true);
    expect(items[0]?.isHub).toBe(false);
    expect(items[0]?.isSpoke).toBe(true);
  });

  it("单机模式没有遥测样本时不伪造百分比", () => {
    const standaloneNode = makeNode({ id: "local", name: "aircreach-tokyo-server", labels: { role: "standalone" } });
    const dir = resolveOverviewHostDirectory({ ...local, nodes: [standaloneNode], hubMode: "off" });
    const items = buildHostWallItems({ directory: dir, telemetry: [], favorites: [], hubFailedServices: 0 });
    expect(items[0]?.cpuPercent).toBeUndefined();
  });

  it("node.list 为空时目录为空（不再凭空合成假本机记录）", () => {
    const dir = resolveOverviewHostDirectory({ ...local, nodes: [], hubMode: "on", hubNodeId: "tokyo-hub" });
    expect(buildHostWallItems({ directory: dir, telemetry: [], favorites: [], hubFailedServices: 0 })).toEqual([]);
  });
});
