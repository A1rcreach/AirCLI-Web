import { describe, expect, it } from "vitest";
import type { NodeRecord } from "../nodes/public";
import { buildHostWallItems, filterHostWall } from "./model";

function makeNode(overrides: Partial<NodeRecord> & { id: string; name: string }): NodeRecord {
  return {
    id: overrides.id,
    name: overrides.name,
    status: overrides.status ?? "online",
    certFp: overrides.certFp ?? "sha256:test",
    joinedAt: overrides.joinedAt ?? 1_700_000_000,
    lastSeen: overrides.lastSeen ?? 1_700_000_000,
    labels: overrides.labels ?? {},
    capabilities: overrides.capabilities ?? [],
    inventoryAsOf: overrides.inventoryAsOf ?? 1_700_000_000,
    inventoryStale: overrides.inventoryStale ?? false,
    pendingGeneration: overrides.pendingGeneration ?? 1,
    appliedGeneration: overrides.appliedGeneration ?? 1,
  };
}

describe("overview/model 排序策略", () => {
  const nodes: NodeRecord[] = [
    makeNode({ id: "joining-host", name: "joining-host", status: "joining" }),
    makeNode({ id: "edge-fukuoka", name: "edge-fukuoka", status: "offline" }),
    makeNode({ id: "edge-osaka", name: "edge-osaka", status: "online" }),
    makeNode({ id: "tokyo-hub", name: "tokyo-hub", status: "online" }),
  ];

  it("默认全部视图按「收藏 → 在线 Hub → 在线边缘 → 离线 → 加入中」排序", () => {
    const items = buildHostWallItems({
      nodes,
      telemetry: [],
      hubNodeId: "tokyo-hub",
      hubFailedServices: 0,
      favorites: [],
    });
    expect(items.map((i) => i.id)).toEqual([
      "tokyo-hub",
      "edge-osaka",
      "edge-fukuoka",
      "joining-host",
    ]);

    // 收藏节点置顶
    const favItems = buildHostWallItems({
      nodes,
      telemetry: [],
      hubNodeId: "tokyo-hub",
      hubFailedServices: 0,
      favorites: ["edge-osaka"],
    });
    expect(favItems[0]?.id).toBe("edge-osaka");
    expect(favItems[1]?.id).toBe("tokyo-hub");
  });

  it("需关注（attention）筛选仍将离线与异常主机排在最前", () => {
    const items = buildHostWallItems({
      nodes,
      telemetry: [],
      hubNodeId: "tokyo-hub",
      hubFailedServices: 0,
      favorites: [],
    });
    const attention = filterHostWall(items, "attention", "");
    expect(attention.map((i) => i.id)).toEqual(["edge-fukuoka", "joining-host"]);
  });
});
