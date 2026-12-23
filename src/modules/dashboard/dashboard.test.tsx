import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestNodesSource, sampleNode } from "../nodes/testing";
import { createTestServicesSource, service } from "../services/testing";
import { createTestCertSource, siteCert } from "../certificates/testing";
import { createTestMonitorSource, finding } from "../monitoring/testing";
import { createTestAuditSource, decision } from "../audit/testing";
import { createAppClient } from "../../api";
import { createTelemetryStream, type ControlTransport, type SessionChannel } from "../../control";
import { renderBackendText } from "../../i18n/backend-text";
import type { NodeTelemetrySnapshot, TelemetrySeriesPoint } from "../../contract/contract";
import {
  _resetDashboardPrefsCacheForTest,
  DASHBOARD_PREFS_STORAGE_KEY,
  DEFAULT_DASHBOARD_PREFS,
  moveDashboardPanel,
  readDashboardPrefs,
  resetDashboardPrefs,
  toggleDashboardPanel,
  updateDashboardPrefs,
} from "./layout-prefs";

const now = () => Math.floor(Date.now() / 1000);

function makeSamples(nodeId: string, count = 8): NodeTelemetrySnapshot[] {
  const base = now() - count * 15;
  return Array.from({ length: count }, (_, i) => ({
    node_id: nodeId,
    online: true,
    ts: base + i * 15,
    cpu_percent: 25 + i * 3,
    load1: 0.8 + i * 0.05,
    load5: 0.7,
    load15: 0.6,
    mem_used_bytes: 4 * 1024 ** 3,
    mem_total_bytes: 8 * 1024 ** 3,
    swap_used_bytes: 0,
    swap_total_bytes: 0,
    disk_used_bytes: 60 * 1024 ** 3,
    disk_total_bytes: 120 * 1024 ** 3,
    net_rx_bps: 1_200_000 + i * 50_000,
    net_tx_bps: 420_000 + i * 20_000,
    net_rx_total_bytes: 10_000_000,
    net_tx_total_bytes: 5_000_000,
    uptime_sec: 86_400,
  }));
}

function createTelemetryTestClient(seriesByNode: Record<string, NodeTelemetrySnapshot[]>, onCall?: (op: string, params: unknown) => void) {
  const telemetry = createTelemetryStream({
    factory: () => ({ readyState: 1, onopen: null, onmessage: null, onerror: null, close: () => {} }),
  });
  const latest = Object.values(seriesByNode)
    .map((s) => s[s.length - 1])
    .filter((s): s is NodeTelemetrySnapshot => Boolean(s));

  const transport: ControlTransport = {
    call: async <T,>(op: string, params?: unknown) => {
      onCall?.(op, params);
      if (op === "node.telemetry.latest") return { result: latest as unknown as T, authzRevision: 1 };
      if (op === "node.telemetry.series") {
        const nodeId = (params as { node_id?: string } | undefined)?.node_id ?? "";
        const points: TelemetrySeriesPoint[] = (seriesByNode[nodeId] ?? []).map((s) => ({
          ts: s.ts,
          sample_count: 1,
          cpu_avg: s.cpu_percent,
          cpu_max: s.cpu_percent,
          mem_used_avg: s.mem_used_bytes,
          mem_used_max: s.mem_used_bytes,
          mem_total: s.mem_total_bytes,
          disk_used_max: s.disk_used_bytes,
          disk_total: s.disk_total_bytes,
          net_rx_bps_avg: s.net_rx_bps,
          net_rx_bps_max: s.net_rx_bps,
          net_tx_bps_avg: s.net_tx_bps,
          net_tx_bps_max: s.net_tx_bps,
        }));
        return { result: { node_id: nodeId, resolution: "raw", points } as unknown as T, authzRevision: 1 };
      }
      return { result: {} as T, authzRevision: 1 };
    },
    login: async () => ({ account: "test", expiresAt: 0 }),
    logout: async () => undefined,
    contract: async () => "",
    fingerprint: "test",
    onResponse: () => () => false,
  };
  const channel: SessionChannel = { open: () => ({ input: () => undefined, close: () => undefined }) };
  return { client: createAppClient(transport, channel, telemetry), telemetry };
}

describe("独立大盘看板（/dashboard）", () => {
  beforeEach(() => {
    localStorage.clear();
    _resetDashboardPrefsCacheForTest();
  });

  afterEach(() => {
    localStorage.clear();
    _resetDashboardPrefsCacheForTest();
  });

  it("渲染无固定骨架全宽画布、KPI 实时条与 5 大可视化面板", async () => {
    const calledOps: string[] = [];
    const { client, telemetry } = createTelemetryTestClient(
      {
        "n-tokyo": makeSamples("n-tokyo"),
        "n-edge": makeSamples("n-edge"),
      },
      (op) => calledOps.push(op),
    );

    await renderRoute("/dashboard", {
      client,
      telemetryStream: telemetry,
      accessSource: createTestFactSource({
        ops: {
          "system.health": verdict(true),
          "node.list": verdict(true),
          "node.telemetry.latest": verdict(true),
          "node.telemetry.series": verdict(true),
          "service.list": verdict(true),
          "cert.list": verdict(true),
          "service.monitor.findings": verdict(true),
          "audit.authz.list": verdict(true),
        },
      }),
      nodesSource: createTestNodesSource({
        nodes: [
          sampleNode({ id: "n-tokyo", name: "tokyo-hub", status: "online" }),
          sampleNode({ id: "n-edge", name: "edge-sg", status: "online" }),
        ],
      }),
      servicesSource: createTestServicesSource({
        services: [service({ name: "web", phase: "running" }), service({ name: "worker", phase: "failed" })],
      }),
      certSource: createTestCertSource([
        siteCert({ name: "api.example.com", notAfter: now() + 5 * 86400 }),
        siteCert({ name: "web.example.com", notAfter: now() + 90 * 86400 }),
      ]),
      monitorSource: createTestMonitorSource({
        findings: [finding({ subject: "orphan-container", severity: "warning" })],
      }),
      auditSource: createTestAuditSource({
        authz: [decision({ requestId: "req-1", op: "service.restart", account: "ops" })],
      }),
    });

    // KPI 条（等待路由与数据挂载完成）
    const kpiStrip = await screen.findByLabelText("核心指标实时条");
    expect(document.querySelector("[data-dashboard-canvas]")).toBeTruthy();
    expect(document.querySelector("[data-live-indicator]")).toBeTruthy();
    expect(within(kpiStrip).getByText("在线主机")).toBeTruthy();
    expect(within(kpiStrip).getByText("健康服务")).toBeTruthy();
    expect(within(kpiStrip).getByText("有效证书")).toBeTruthy();
    expect(within(kpiStrip).getByText("活跃告警与未读")).toBeTruthy();

    // 5 大面板
    const telemetryPanel = await screen.findByRole("region", { name: "主机资源与网络遥测时序" });
    expect(await within(telemetryPanel).findByText("CPU / 内存 / 磁盘使用率")).toBeTruthy();
    expect(within(telemetryPanel).getByText("网络吞吐（入站 RX / 出站 TX）")).toBeTruthy();

    const nodesPanel = screen.getByRole("region", { name: "主机健康与负载对比矩阵" });
    expect(await within(nodesPanel).findByText("tokyo-hub")).toBeTruthy();
    expect(within(nodesPanel).getByText("edge-sg")).toBeTruthy();

    const servicesPanel = screen.getByRole("region", { name: "服务运行态分布与异常清单" });
    expect(await within(servicesPanel).findByText("worker")).toBeTruthy();

    const certsPanel = screen.getByRole("region", { name: "证书到期时间轴与剩余天数" });
    expect(await within(certsPanel).findByText("api.example.com")).toBeTruthy();

    const alertsPanel = screen.getByRole("region", { name: "近期告警与事件实时流" });
    expect(await within(alertsPanel).findByText("orphan-container")).toBeTruthy();
    expect(await within(alertsPanel).findByText(/service.restart/)).toBeTruthy();

    // 不向后端发送未注册的 setting key
    expect(calledOps.some((op) => op.startsWith("setting."))).toBe(false);
  });

  it("非管理员无权读取 node.telemetry.series 时优雅降级为权限提示，不白屏不报错", async () => {
    await renderRoute("/dashboard", {
      accessSource: createTestFactSource({
        ops: {
          "system.health": verdict(true),
          "node.list": verdict(true),
          "node.telemetry.latest": verdict(true),
          "node.telemetry.series": verdict(false, "read", "none", "no-rule"),
          "service.list": verdict(true),
          "cert.list": verdict(true),
        },
      }),
      nodesSource: createTestNodesSource({
        nodes: [sampleNode({ id: "n-1", name: "node-1", status: "online" })],
      }),
    });

    const telemetryPanel = await screen.findByRole("region", { name: "主机资源与网络遥测时序" });
    expect(within(telemetryPanel).getByText("当前账号无权查看此面板数据")).toBeTruthy();
    expect(telemetryPanel.textContent).toContain(renderBackendText("zh-CN", { key: "reason.no-rule" }));
  });

  it("布局偏好（时间窗、隐藏面板、排序、恢复默认）仅持久化到 localStorage", () => {
    expect(readDashboardPrefs()).toEqual(DEFAULT_DASHBOARD_PREFS);

    updateDashboardPrefs({ windowMinutes: 60, refreshSec: 15, selectedNodeId: "n-tokyo" });
    toggleDashboardPanel("certs");
    moveDashboardPanel("nodes", "up");

    const raw = localStorage.getItem(DASHBOARD_PREFS_STORAGE_KEY);
    expect(raw).toBeTruthy();

    // 模拟页面重新加载
    _resetDashboardPrefsCacheForTest();
    const restored = readDashboardPrefs();
    expect(restored.windowMinutes).toBe(60);
    expect(restored.refreshSec).toBe(15);
    expect(restored.selectedNodeId).toBe("n-tokyo");
    expect(restored.hiddenPanels).toEqual(["certs"]);
    expect(restored.panelOrder[0]).toBe("nodes");
    expect(restored.panelOrder[1]).toBe("telemetry");

    resetDashboardPrefs();
    expect(readDashboardPrefs()).toEqual(DEFAULT_DASHBOARD_PREFS);
  });

  it("支持时间窗切换、节点聚焦与全部隐藏后的空态恢复", async () => {
    const user = userEvent.setup();
    const seriesParams: unknown[] = [];
    const { client, telemetry } = createTelemetryTestClient(
      { "n-tokyo": makeSamples("n-tokyo") },
      (op, params) => {
        if (op === "node.telemetry.series") seriesParams.push(params);
      },
    );

    await renderRoute("/dashboard", {
      client,
      telemetryStream: telemetry,
      accessSource: createTestFactSource({
        ops: {
          "system.health": verdict(true),
          "node.list": verdict(true),
          "node.telemetry.latest": verdict(true),
          "node.telemetry.series": verdict(true),
          "service.list": verdict(true),
          "cert.list": verdict(true),
        },
      }),
      nodesSource: createTestNodesSource({
        nodes: [sampleNode({ id: "n-tokyo", name: "tokyo-hub", status: "online" })],
      }),
    });

    // 切换时间窗到 6h -> 带 since 参数请求
    const btn6h = await screen.findByRole("button", { name: "6h" });
    await user.click(btn6h);
    expect(btn6h.getAttribute("aria-pressed")).toBe("true");
    expect(readDashboardPrefs().windowMinutes).toBe(360);

    // 聚焦单节点
    const focusBtn = await screen.findByRole("button", { name: "在看板聚焦此主机" });
    await user.click(focusBtn);
    expect(readDashboardPrefs().selectedNodeId).toBe("n-tokyo");

    // 全部隐藏后展示空态与恢复按钮
    updateDashboardPrefs({ hiddenPanels: ["telemetry", "nodes", "services", "certs", "alerts"] });
    expect(await screen.findByText("所有面板均已隐藏")).toBeTruthy();
    const resetBtn = screen.getByRole("button", { name: "恢复默认布局" });
    await user.click(resetBtn);
    expect(await screen.findByRole("region", { name: "主机资源与网络遥测时序" })).toBeTruthy();
  });
});
