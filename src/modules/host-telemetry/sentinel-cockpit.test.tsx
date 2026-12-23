import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { NodeTelemetrySnapshot, NodeTelemetryTopResult } from "../../contract/contract";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createAppClient } from "../../api";
import { createTelemetryStream, type ControlTransport, type SessionChannel } from "../../control";
import { ControlError } from "../../control/transport";
import { NodeDetailPanels } from "./NodeDetailPanels";
import { NodeCapabilitiesPanel } from "./NodeCapabilitiesPanel";
import { NodeTopProcessesPanel } from "./NodeTopProcessesPanel";

function makeClient(onCall: (op: string, params: unknown) => Promise<unknown>) {
  const telemetry = createTelemetryStream({
    factory: () => ({ readyState: 1, onopen: null, onmessage: null, onerror: null, close: () => {} }),
  });
  const transport: ControlTransport = {
    call: async <T,>(op: string, params?: unknown) => ({ result: (await onCall(op, params)) as T, authzRevision: 1 }),
    login: async () => ({ account: "admin", expiresAt: 0 }),
    logout: async () => undefined,
    contract: async () => "",
    fingerprint: "test",
    onResponse: () => () => false,
  };
  const channel: SessionChannel = { open: () => ({ input: () => undefined, close: () => undefined }) };
  return createAppClient(transport, channel, telemetry);
}

describe("Sentinel Batch 3 驾驶舱组件", () => {
  it("P1 细分面板：member 裁剪无 detail 字段时整块隐藏不报错", async () => {
    const memberSnapshot: NodeTelemetrySnapshot = {
      node_id: "n-1",
      ts: 1000,
      online: true,
      cpu_percent: 22.5,
      load1: 0.8,
      mem_used_bytes: 2 * 1024 ** 3,
      mem_total_bytes: 8 * 1024 ** 3,
    };
    const { container } = await renderWithProviders(<NodeDetailPanels latest={memberSnapshot} />);
    expect(container.querySelector("[data-sentinel-detail-panels]")).toBeNull();
  });

  it("P1 细分面板：存在挂载点、磁盘 I/O、网卡与系统压力时清晰渲染", async () => {
    const fullSnapshot: NodeTelemetrySnapshot = {
      node_id: "n-1",
      ts: 1000,
      online: true,
      mounts: [{ mount: "/data", fs: "ext4", used_bytes: 50 * 1024 ** 3, total_bytes: 100 * 1024 ** 3, inode_used_pct: 12.3 }],
      disk_read_bps: 10 * 1024 * 1024,
      disk_write_bps: 4 * 1024 * 1024,
      disk_io_util_pct: 18.5,
      nics: [{ name: "eth0", rx_bps: 2_000_000, tx_bps: 1_000_000, rx_errs: 2, tx_errs: 0, rx_drop: 1, tx_drop: 0 }],
      psi_cpu_some: 0.4,
      psi_mem_some: 0.1,
      psi_io_some: 1.2,
      tcp_conn: 120,
      tcp_established: 88,
      udp_conn: 14,
      fd_used: 512,
      fd_max: 65536,
      process_count: 142,
      thread_count: 410,
      clock_synced: true,
    };
    await renderWithProviders(<NodeDetailPanels latest={fullSnapshot} />);
    expect(screen.getByText("/data")).toBeTruthy();
    expect(screen.getByText("eth0")).toBeTruthy();
    expect(screen.getByText("时钟已同步")).toBeTruthy();
  });

  it("P2 能力面板：unsupported 隐藏、unprivileged 展示权限提示、ready 展示指标", async () => {
    const { container } = await renderWithProviders(
      <NodeCapabilitiesPanel
        capabilities={{
          systemd: { status: "ready", observed_at: 1000, failed_count: 0 },
          docker: { status: "unprivileged", observed_at: 1000, note: "需要 docker 组权限", running: 0, stopped: 0, total: 0 },
          kube: { status: "unsupported", observed_at: 1000 },
          gpu: { status: "unsupported", observed_at: 1000 },
        }}
      />,
    );
    expect(container.querySelector('[data-capability-item="systemd"]')).not.toBeNull();
    expect(container.querySelector('[data-capability-item="docker"]')).not.toBeNull();
    expect(container.querySelector('[data-capability-item="kube"]')).toBeNull();
    expect(container.querySelector('[data-capability-item="gpu"]')).toBeNull();
    expect(screen.getByText("需要 docker 组权限")).toBeTruthy();
  });

  it("按需 Top N 进程面板：挂载不自动调用，仅点击打开时触发并渲染受管服务标签", async () => {
    const calls: string[] = [];
    const topRes: NodeTelemetryTopResult = {
      node_id: "n-1",
      ts: 1000,
      by_cpu: [{ pid: 421, comm: "nginx", state: "S", cpu_pct: 14.2, rss_bytes: 64 * 1024 * 1024, service_name: "edge-proxy" }],
      by_mem: [{ pid: 512, comm: "postgres", state: "S", cpu_pct: 2.1, rss_bytes: 512 * 1024 * 1024 }],
    };
    const client = makeClient(async (op) => {
      calls.push(op);
      return topRes;
    });

    await renderWithProviders(<NodeTopProcessesPanel nodeId="n-1" online />, {
      client,
      accessSource: createTestFactSource({ ops: { "node.telemetry.top": verdict(true) } }),
    });
    expect(calls).toEqual([]);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "查看进程" }));
    await waitFor(() => expect(calls).toEqual(["node.telemetry.top"]));
    expect(await screen.findByText("nginx")).toBeTruthy();
    expect(screen.getByText("edge-proxy")).toBeTruthy();
  });

  it("按需 Top N 进程面板：非 admin 收到 AIR-DENIED 时优雅提示不报错", async () => {
    const client = makeClient(async () => {
      throw new ControlError(403, "forbidden", "AIR-DENIED", null, null);
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await renderWithProviders(<NodeTopProcessesPanel nodeId="n-1" online />, {
      client,
      accessSource: createTestFactSource({ ops: { "node.telemetry.top": verdict(true) } }),
    });
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "查看进程" }));
      expect(await screen.findByText("仅管理员可按需查看宿主机进程列表。")).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });
});

import { HostCard } from "../overview/HostCard";
import { buildHostWallItems, resolveOverviewHostDirectory } from "../overview/model";
import type { NodeRecord } from "../nodes/public";

function makeTestNode(id: string, status: NodeRecord["status"] = "online"): NodeRecord {
  return {
    id,
    name: id,
    labels: {},
    status,
    certFp: "",
    joinedAt: 0,
    lastSeen: 0,
    appliedGeneration: 1,
    pendingGeneration: 1,
    inventoryAsOf: 0,
    inventoryStale: false,
    capabilities: [],
  };
}

describe("HostCard 2×2 核心指标与缺失态", () => {
  it("有核数时渲染 CPU / 负载饱和度 / 内存 / 最满挂载点磁盘；缺核数时不画负载进度条；缺失与离线严格显示 —", async () => {
    const dir = resolveOverviewHostDirectory({
      localHostId: "local",
      hubMode: "on",
      hubNodeId: "n-cores",
      nodes: [
        makeTestNode("n-cores", "online"),
        makeTestNode("n-nocores", "online"),
        makeTestNode("n-off", "offline"),
      ],
    });
    const items = buildHostWallItems({
      directory: dir,
      hubFailedServices: 0,
      favorites: [],
      telemetry: [
        {
          node_id: "n-cores",
          ts: 1000,
          online: true,
          cpu_percent: 42.5,
          load1: 2.0,
          mem_used_bytes: 4 * 1024 ** 3,
          mem_total_bytes: 8 * 1024 ** 3,
          disk_used_bytes: 80 * 1024 ** 3,
          disk_total_bytes: 100 * 1024 ** 3,
          disk_mount: "/data",
          static: { logical_cores: 4 },
        },
        {
          node_id: "n-nocores",
          ts: 1000,
          online: true,
          load1: 1.5,
        },
      ],
    });

    const { container } = await renderWithProviders(
      <div>
        {items.map((item) => (
          <HostCard key={item.id} item={item} />
        ))}
      </div>,
    );

    // n-cores: CPU 42.5%, Load 2.00 (4c · 50%), Disk /data
    const coresCard = container.querySelector('[data-host-card="n-cores"]');
    expect(coresCard?.textContent).toContain("42.5%");
    expect(coresCard?.textContent).toContain("2.00");
    expect(coresCard?.textContent).toContain("4c · 50%");
    expect(coresCard?.textContent).toContain("/data");

    // n-nocores: 缺核数时仅显 load1 数值 1.50，且负载格不画 HairlineMeter 进度条，缺失 CPU/Mem/Disk 严格显示 —
    const noCoresCard = container.querySelector('[data-host-card="n-nocores"]');
    const loadCell = noCoresCard?.querySelector('[data-metric-cell="负载"]');
    expect(loadCell?.textContent).toContain("1.50");
    expect(loadCell?.querySelector('[role="progressbar"]')).toBeNull();
    expect(noCoresCard?.querySelector('[data-metric-cell="CPU 使用率"]')?.textContent).toContain("—");

    // n-off: 离线严格显示 —
    const offCard = container.querySelector('[data-host-card="n-off"]');
    expect(offCard?.querySelector('[data-metric-cell="CPU 使用率"]')?.textContent).toContain("—");
    expect(offCard?.querySelector('[data-metric-cell="负载"]')?.textContent).toContain("—");
  });
});
