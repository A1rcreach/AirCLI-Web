import { describe, expect, it } from "vitest";
import {
  buildTopologyGraph,
  layoutTopology,
  routeTopologyEdge,
  makeNodeId,
  matchServicesForUpstream,
  traceLineage,
  type BuildTopologyInput,
} from "./index";

const NOW_SEC = 1_800_000_000;
const NOW_MS = NOW_SEC * 1000;
const DAY = 86_400;

function sampleInput(): BuildTopologyInput {
  return {
    currentHostId: "local",
    nowMs: NOW_MS,
    gatewayStatus: { phase: "running" },
    sites: [
      {
        name: "status",
        hosts: ["status.aircreach.dev"],
        cert: "status",
        routes: [{ path: "/", upstream: "127.0.0.1:3002" }],
      },
      {
        name: "aircreach",
        hosts: ["aircreach.dev"],
        cert: "aircreach.dev",
        routes: [
          { path: "/", upstream: "console" },
          { path: "/grafana", upstream: "127.0.0.1:3000" },
        ],
      },
      {
        name: "shop-draft",
        hosts: ["shop.aircreach.dev"],
        cert: "",
        routes: [{ path: "/", upstream: "127.0.0.1:8080" }],
      },
      {
        name: "broken-site",
        hosts: ["broken.aircreach.dev"],
        cert: "ghost-cert",
        routes: [{ path: "/api", upstream: "127.0.0.1:9999" }],
      },
    ],
    certs: [
      {
        name: "status",
        domains: ["status.aircreach.dev"],
        issuer: "Let's Encrypt",
        notAfter: NOW_SEC + 55 * DAY,
      },
      {
        name: "aircreach.dev",
        domains: ["aircreach.dev"],
        issuer: "Let's Encrypt",
        notAfter: NOW_SEC + 12 * DAY,
      },
    ],
    services: [
      {
        name: "uptime-kuma",
        runtime: "docker",
        phase: "running",
        ports: [3002],
        listeningPorts: [3002],
        target: "n-edge-a",
      },
      {
        name: "web",
        runtime: "systemd",
        phase: "running",
        ports: [3000],
        listeningPorts: [3000],
        target: "",
      },
      {
        name: "shop",
        runtime: "docker",
        phase: "running",
        ports: [8080],
        listeningPorts: [8080],
        target: "",
      },
      {
        name: "minio",
        runtime: "docker",
        phase: "failed",
        ports: [9000],
        listeningPorts: [],
        target: "n-edge-b",
      },
    ],
    nodes: [
      { id: "hub-1", name: "tokyo-hub", status: "online", labels: { role: "hub", region: "tyo" } },
      { id: "n-edge-a", name: "edge-osaka", status: "online", labels: { role: "edge", region: "osa" } },
      { id: "n-edge-b", name: "edge-fukuoka", status: "offline", labels: { role: "edge" } },
    ],
  };
}

describe("topology model & layout", () => {
  it("按四层真实契约组装关系，并显式记录无证书、缺证书、未匹配上游缺口且不伪造 console 服务", () => {
    const graph = buildTopologyGraph(sampleInput());

    // console 路由不应生成 service:console
    expect(graph.nodes.some((n) => n.id === makeNodeId("service", "console"))).toBe(false);

    // 健康四层链路：status -> cert:status -> service:uptime-kuma -> node:n-edge-a
    expect(graph.edges).toContainEqual(
      expect.objectContaining({
        from: "gateway:status",
        to: "certificate:status",
        tone: "healthy",
      }),
    );
    expect(graph.edges).toContainEqual(
      expect.objectContaining({
        from: "certificate:status",
        to: "service:uptime-kuma",
        tone: "healthy",
      }),
    );
    expect(graph.edges).toContainEqual(
      expect.objectContaining({
        from: "service:uptime-kuma",
        to: "node:n-edge-a",
        tone: "healthy",
      }),
    );

    // 证书临期链路
    expect(graph.nodes.find((n) => n.id === "certificate:aircreach.dev")?.tone).toBe("expiring");
    expect(graph.edges).toContainEqual(
      expect.objectContaining({
        from: "certificate:aircreach.dev",
        to: "service:web",
        tone: "expiring",
        label: "/grafana",
      }),
    );

    // 无证书站点直连服务（directNoTls）
    expect(graph.edges).toContainEqual(
      expect.objectContaining({
        from: "gateway:shop-draft",
        to: "service:shop",
        directNoTls: true,
        tone: "warning",
      }),
    );

    // 离线节点 + 失败服务 -> danger
    expect(graph.edges).toContainEqual(
      expect.objectContaining({
        from: "service:minio",
        to: "node:n-edge-b",
        tone: "danger",
      }),
    );

    // 缺口记录齐全
    expect(graph.gaps.map((g) => g.kind)).toEqual(
      expect.arrayContaining(["no_cert", "missing_cert", "unmatched_upstream"]),
    );
    expect(graph.resolvedHostNodeId).toBe("node:hub-1");
  });

  it("traceLineage 精准追踪完整上下游并排除无关分支", () => {
    const graph = buildTopologyGraph(sampleInput());
    const lineage = traceLineage(graph, "service:uptime-kuma");
    expect(lineage).not.toBeNull();
    expect(lineage?.upstreamNodes.map((n) => n.id)).toEqual(["gateway:status", "certificate:status"]);
    expect(lineage?.downstreamNodes.map((n) => n.id)).toEqual(["node:n-edge-a"]);
    expect(lineage?.relatedNodeIds.has("gateway:shop-draft")).toBe(false);
    expect(traceLineage(graph, "service:does-not-exist")).toBeNull();
  });

  it("空图与单节点输入保持安全且布局包围盒有效", () => {
    const empty = buildTopologyGraph({ currentHostId: "local", nowMs: NOW_MS });
    expect(empty.nodes).toHaveLength(0);
    expect(empty.edges).toHaveLength(0);
    const emptyLayout = layoutTopology(empty);
    expect(emptyLayout.bounds.width).toBeGreaterThan(0);
    expect(emptyLayout.bounds.height).toBeGreaterThan(0);

    const single = buildTopologyGraph({
      currentHostId: "local",
      nowMs: NOW_MS,
      nodes: [{ id: "solo", name: "solo-host", status: "online", labels: {} }],
    });
    const singleLayout = layoutTopology(single);
    expect(singleLayout.nodes).toHaveLength(1);
    expect(Number.isFinite(singleLayout.nodes[0]?.x)).toBe(true);
  });

  it("unix socket 路径精确匹配同名服务", () => {
    const hits = matchServicesForUpstream("unix:/run/api/api.sock", [
      { name: "api", runtime: "systemd", phase: "running", ports: [], listeningPorts: [], target: "" },
    ]);
    expect(hits.map((s) => s.name)).toEqual(["api"]);
  });

  it("layoutTopology 生成四列递增 X 坐标与有效三次贝塞尔弧线", () => {
    const graph = buildTopologyGraph(sampleInput());
    const layout = layoutTopology(graph);
    expect(layout.columns.map((c) => c.layer)).toEqual(["gateway", "certificate", "service", "node"]);
    for (let i = 1; i < layout.columns.length; i++) {
      const cur = layout.columns[i];
      const prev = layout.columns[i - 1];
      expect(cur && prev && cur.x > prev.x).toBe(true);
    }
    expect(layout.edges.length).toBe(graph.edges.length);
    for (const edge of layout.edges) {
      expect(edge.path.startsWith("M ")).toBe(true);
      expect(edge.path).toContain(" C ");
    }
  });

  it("跨层无 TLS 直连绕开中间列证书卡片，且采样点落在画布边界内", () => {
    const graph = buildTopologyGraph(sampleInput());
    const layout = layoutTopology(graph);
    const direct = layout.edges.find((e) => e.edge.directNoTls && e.edge.from === "gateway:shop-draft");
    expect(direct).toBeDefined();
    if (!direct) return;
    expect(direct.detoured).toBe(true);

    const from = layout.nodes.find((n) => n.node.id === direct.edge.from);
    const to = layout.nodes.find((n) => n.node.id === direct.edge.to);
    expect(from && to).toBeTruthy();
    if (!from || !to) return;
    const lo = Math.min(
      ["gateway", "certificate", "service", "node"].indexOf(from.node.layer),
      ["gateway", "certificate", "service", "node"].indexOf(to.node.layer),
    );
    const hi = Math.max(
      ["gateway", "certificate", "service", "node"].indexOf(from.node.layer),
      ["gateway", "certificate", "service", "node"].indexOf(to.node.layer),
    );
    const obstacles = layout.nodes.filter((n) => {
      const i = ["gateway", "certificate", "service", "node"].indexOf(n.node.layer);
      return i > lo && i < hi;
    });
    expect(obstacles.some((n) => n.node.id === "certificate:aircreach.dev")).toBe(true);

    const route = routeTopologyEdge(direct.edge, layout);
    expect(route.detoured).toBe(true);
    expect(route.samples.length).toBeGreaterThan(8);
    for (const p of direct.samples) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(layout.bounds.width);
      expect(p.y).toBeLessThanOrEqual(layout.bounds.height);
      for (const box of obstacles) {
        const inside =
          p.x > box.x &&
          p.x < box.x + box.width &&
          p.y > box.y &&
          p.y < box.y + box.height;
        expect(inside).toBe(false);
      }
    }
  });
});
