import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createFakeTransport } from "../../testing/fake-transport";
import { createTestFleetSource, sampleNode, SAMPLE_HUB } from "../fleet/testing";
import { createControlFleetSource } from "../fleet/source";
import type { AppClient } from "../../api";
import type { NodeTelemetrySnapshot, TelemetrySeriesPoint } from "../../contract/contract";

const NODE_OPS = Object.fromEntries(
  ["node.list", "node.show", "node.hub.status", "node.desired.submit", "node.rename", "node.labels.set"].map((op) => [
    op,
    verdict(true, op.endsWith(".list") || op.endsWith(".show") || op.endsWith(".status") ? "read" : "write", "standard"),
  ]),
);

function access() {
  return createTestFactSource({ ops: NODE_OPS });
}

const HUB_OFF = { mode: "off", nodeId: "", hubEndpoint: "", heartbeatSec: 30, offlineSec: 90, caFingerprint: "" } as const;

describe("单机与集群 /hosts/local 主机详情", () => {
  it("单机模式（HubOff，node.list=[]）打开 /hosts/local 正常渲染，不报 404 且不展示集群专属卡片", async () => {
    const fleetSource = createTestFleetSource({ hub: HUB_OFF, nodes: [] });
    await renderRoute("/hosts/local", { fleetSource, accessSource: access() });
    expect(await screen.findByRole("heading", { name: "localhost" })).toBeTruthy();
    expect(screen.queryByText(/渲染或加载时出错/)).toBeNull();
    expect(screen.queryByText("对象不存在")).toBeNull();
    expect(screen.getByRole("button", { name: "改名与标签" })).toBeTruthy();
    expect(screen.queryByText("签名期望")).toBeNull();
    expect(screen.queryByText("危险操作")).toBeNull();
  });

  it("集群模式（HubOn）打开 /hosts/local 解析为本机 Hub 节点，并以 node.show 代次展示签名期望", async () => {
    const hubNode = sampleNode({ id: "hub-1", name: "localhost", labels: { role: "hub" }, appliedGeneration: 2, pendingGeneration: 3 });
    const fleetSource = createTestFleetSource({ hub: SAMPLE_HUB, nodes: [hubNode] });
    await renderRoute("/hosts/local", { fleetSource, accessSource: access() });
    expect(await screen.findByRole("heading", { name: "localhost" })).toBeTruthy();
    expect(screen.queryByText(/渲染或加载时出错/)).toBeNull();
    expect(screen.getByText("签名期望")).toBeTruthy();
    expect(screen.getByText("已应用代次")).toBeTruthy();
    expect(screen.getByText("待应用代次")).toBeTruthy();
    expect(screen.getAllByText("hub-1").length).toBeGreaterThan(0);
  });

  it("单机模式 /hosts/local 遥测面板以 node_id=local 拉取序列并渲染该样本", async () => {
    const seriesParams: unknown[] = [];
    const localSample: NodeTelemetrySnapshot = {
      node_id: "local",
      online: true,
      ts: Math.floor(Date.now() / 1000),
      cpu_percent: 21.5,
      load1: 1.25,
      load5: 0.75,
      load15: 0.5,
      mem_used_bytes: 2 * 1024 ** 3,
      mem_total_bytes: 8 * 1024 ** 3,
      swap_used_bytes: 0,
      swap_total_bytes: 0,
      disk_used_bytes: 10 * 1024 ** 3,
      disk_total_bytes: 40 * 1024 ** 3,
      net_rx_bps: 1024,
      net_tx_bps: 512,
      net_rx_total_bytes: 0,
      net_tx_total_bytes: 0,
      uptime_sec: 7200,
    };
    const localPoint: TelemetrySeriesPoint = {
      ts: localSample.ts,
      sample_count: 1,
      cpu_avg: localSample.cpu_percent,
      mem_used_avg: localSample.mem_used_bytes,
      mem_total: localSample.mem_total_bytes,
      disk_used_max: localSample.disk_used_bytes,
      disk_total: localSample.disk_total_bytes,
      net_rx_bps_avg: localSample.net_rx_bps,
      net_tx_bps_avg: localSample.net_tx_bps,
    };
    const localSeries: readonly TelemetrySeriesPoint[] = [localPoint];
    const emptySeries: readonly TelemetrySeriesPoint[] = [];
    const client = {
      async call(op: string, params?: unknown) {
        if (op === "node.telemetry.series") {
          seriesParams.push(params);
          const nid = (params as { node_id?: string } | undefined)?.node_id ?? "";
          return { node_id: nid, resolution: "raw", points: nid === "local" ? [localPoint] : [] };
        }
        if (op === "node.telemetry.latest") return [localSample];
        return {};
      },
      forNode() {
        return this;
      },
      telemetry: {
        seed() {},
        latest: (id: string) => (id === "local" ? localSample : undefined),
        latestAll: () => [localSample],
        subscribeAll: () => () => {},
        series: (id: string) => (id === "local" ? localSeries : emptySeries),
        subscribeNode: () => () => {},
      },
    } as unknown as AppClient;
    const fleetSource = createTestFleetSource({ hub: HUB_OFF, nodes: [] });
    await renderRoute("/hosts/local", { fleetSource, accessSource: access(), client });
    expect(await screen.findByRole("heading", { name: "localhost" })).toBeTruthy();
    await waitFor(() => expect(seriesParams).toContainEqual({ node_id: "local" }));
    expect(seriesParams.every((p) => (p as { node_id?: string }).node_id === "local")).toBe(true);
    await waitFor(() => expect(screen.getByText("负载 1.25 · 0.75 · 0.50")).toBeTruthy());
    expect(screen.queryByText("正在等待主机遥测采样…")).toBeNull();
  });

  it('真实数据源 show("local") 调用 node.show { id: "local" } 且不暴露任何 internal op 调用', async () => {
    const called: { op: string; params: unknown }[] = [];
    const transport = createFakeTransport(
      (op, params) => {
        called.push({ op, params });
        return {
          node: {
            id: "local",
            name: "box-1",
            labels: { role: "standalone", os: "linux", arch: "amd64" },
            status: "online",
            cert_fp: "",
            joined_at: 0,
            last_seen: 1_766_000_000,
            applied_generation: 0,
            pending_generation: 0,
            inventory_as_of: 0,
            inventory_stale: false,
            host_capabilities: [],
            host_capabilities_as_of: 0,
            host_capabilities_stale: true,
          },
          inventory_json: "",
        };
      },
      { fingerprint: "fp" },
    );
    const src = createControlFleetSource(transport);
    const res = await src.show("local");
    expect(res.node.id).toBe("local");
    expect(res.node.name).toBe("box-1");
    expect(res.node.hostCapabilitiesStale).toBe(true);
    expect(res.node.hostCapabilitiesAsOf).toBe(0);
    expect(called).toEqual([{ op: "node.show", params: { id: "local" } }]);
    expect("getDesired" in src).toBe(false);
  });
});
