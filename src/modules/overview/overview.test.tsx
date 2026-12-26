import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestFleetSource, sampleNode, SAMPLE_HUB } from "../fleet/testing";
import { createTestCertSource, siteCert } from "../certificates/testing";
import { createTestServicesSource, service } from "../services/testing";
import { createTestDiscoverySource, finding } from "../discovery/testing";
import { createTestGatewaySource, gatewaySite, gatewayStatus } from "../sites/testing";
import { createTestNotificationSource, notification } from "../notifications/testing";
import { resetFavoriteHosts } from "../../node-scope/host-favorites";
import { resetOverviewHostView } from "./prefs";
import { STORAGE_KEYS } from "../../primitive/storage";
import type { AppClient } from "../../api";
import type { NodeTelemetrySnapshot, TelemetrySeriesPoint } from "../../contract/contract";

const now = () => Math.floor(Date.now() / 1000);

const EMPTY_SERIES: readonly TelemetrySeriesPoint[] = [];

function makeTelemetryClient(samples: readonly NodeTelemetrySnapshot[]): AppClient {
  const seriesById = new Map<string, readonly TelemetrySeriesPoint[]>(
    samples.map((s) => [s.node_id, [{ ts: s.ts, sample_count: 1, cpu_avg: s.cpu_percent, mem_used_avg: s.mem_used_bytes, mem_total: s.mem_total_bytes }]]),
  );
  return {
    async call(op: string) {
      if (op === "node.telemetry.latest") return samples;
      if (op === "node.telemetry.series") return EMPTY_SERIES;
      if (op === "node.list") return { nodes: [] };
      return {};
    },
    forNode() {
      return this;
    },
    telemetry: {
      seed() {},
      latest: (id: string) => samples.find((s) => s.node_id === id),
      latestAll: () => samples,
      subscribeAll: () => () => {},
      series: (id: string) => seriesById.get(id) ?? EMPTY_SERIES,
      subscribeNode: () => () => {},
    },
  } as unknown as AppClient;
}

const fullAccess = () =>
  createTestFactSource({
    ops: {
      "system.health": verdict(true),
      "node.list": verdict(true),
      "cert.list": verdict(true),
      "gateway.status": verdict(true),
      "gateway.site.list": verdict(true),
      "service.list": verdict(true),
      "service.monitor.findings": verdict(true),
    },
  });

describe("首页（全局主机态势墙）", () => {
  beforeEach(() => {
    localStorage.clear();
    resetFavoriteHosts();
    resetOverviewHostView();
  });

  afterEach(() => {
    localStorage.clear();
    resetFavoriteHosts();
    resetOverviewHostView();
  });

  it("渲染旗舰 Bento 首屏（2×3 KPI + 世界小地图联动筛选）、全部主机态势卡、高密度列表双视图与底部待处理事项", async () => {
    const user = userEvent.setup();
    const t = now();
    const fleetSource = createTestFleetSource({
      hub: { ...SAMPLE_HUB, nodeId: "hub-tokyo" },
      nodes: [
        sampleNode({
          id: "hub-tokyo",
          name: "Tokyo-Hub",
          status: "online",
          labels: { country: "JP", os: "Ubuntu 24.04", ip: "10.0.0.1" },
          hostCapabilities: [{ kind: "docker", state: "ready" }, { kind: "systemd", state: "ready" }], hostCapabilitiesAsOf: 1, hostCapabilitiesStale: false,
        }),
        sampleNode({
          id: "edge-sg",
          name: "Singapore-Edge",
          status: "online",
          labels: { country: "SG", os: "Debian 12", ip: "10.0.0.2" },
          hostCapabilities: [{ kind: "docker", state: "ready" }], hostCapabilitiesAsOf: 1, hostCapabilitiesStale: false,
        }),
        sampleNode({
          id: "edge-de",
          name: "Frankfurt-Edge",
          status: "offline",
          labels: { country: "DE", ip: "10.0.0.3" },
        }),
      ],
    });

    const samples: NodeTelemetrySnapshot[] = [
      {
        node_id: "hub-tokyo",
      online: true,
        ts: t,
        cpu_percent: 32.5,
        load1: 0.85,
        load5: 0.7,
        load15: 0.6,
        mem_used_bytes: 4 * 1024 ** 3,
        mem_total_bytes: 16 * 1024 ** 3,
        swap_used_bytes: 0,
        swap_total_bytes: 0,
        disk_used_bytes: 40 * 1024 ** 3,
        disk_total_bytes: 100 * 1024 ** 3,
        net_rx_bps: 1024 * 512,
        net_tx_bps: 1024 * 256,
        net_rx_total_bytes: 12 * 1024 ** 3,
        net_tx_total_bytes: 8 * 1024 ** 3,
        uptime_sec: 86_400 * 14 + 3600 * 5,
      },
      {
        node_id: "edge-sg",
      online: true,
        ts: t,
        cpu_percent: 88.2,
        load1: 4.12,
        load5: 3.9,
        load15: 3.5,
        mem_used_bytes: 6 * 1024 ** 3,
        mem_total_bytes: 8 * 1024 ** 3,
        swap_used_bytes: 0,
        swap_total_bytes: 0,
        disk_used_bytes: 30 * 1024 ** 3,
        disk_total_bytes: 80 * 1024 ** 3,
        net_rx_bps: 1024 * 1024 * 2,
        net_tx_bps: 1024 * 1024,
        net_rx_total_bytes: 5 * 1024 ** 3,
        net_tx_total_bytes: 4 * 1024 ** 3,
        uptime_sec: 86_400 * 3,
      },
    ];

    await renderRoute("/overview", {
      accessSource: fullAccess(),
      client: makeTelemetryClient(samples),
      fleetSource,
      certSource: createTestCertSource([
        siteCert({ name: "soon.example", notAfter: t + 5 * 86_400 }),
        siteCert({ name: "ok.example", notAfter: t + 60 * 86_400 }),
      ]),
      servicesSource: createTestServicesSource({
        services: [
          service({ name: "api", phase: "running" }),
          service({ name: "worker", phase: "failed" }),
        ],
      }),
      gatewaySource: createTestGatewaySource({
        status: gatewayStatus({ phase: "running", sites: 2 }),
        sites: [gatewaySite({ name: "a" }), gatewaySite({ name: "b" })],
      }),
      discoverySource: createTestDiscoverySource({
        findings: [finding({ id: 1, subject: "worker", severity: "warning", detail: "退出码 1" })],
      }),
      notificationSource: createTestNotificationSource([notification(1, { read: false })]),
    });

    // 1. 顶部 5 枚通透玻璃摘要胶囊
    const summary = await screen.findByRole("region", { name: "全局态势摘要" });
    await waitFor(() => {
      expect(summary.textContent).toContain("在线主机");
      expect(summary.textContent).toContain("2");
      expect(summary.textContent).toContain("/ 3");
      expect(summary.textContent).toContain("1 异常");
      expect(summary.textContent).toContain("1 张临期");
      expect(summary.textContent).toContain("点亮 3 个地区");
      expect(summary.textContent).toContain("实时下行");
      expect(summary.textContent).toContain("实时上行");
      expect(summary.textContent).toContain("累计 29.0 GiB");
      expect(summary.textContent).toContain("全球主机拓扑");
    });

    // 2. 主机卡片墙：全部 3 台主机出现，展示真实遥测与控制面上下文
    const wall = screen.getByRole("region", { name: "全部主机态势墙" });
    expect(within(wall).getByText("Tokyo-Hub")).toBeInTheDocument();
    expect(within(wall).getByText("Singapore-Edge")).toBeInTheDocument();
    expect(within(wall).getByText("Frankfurt-Edge")).toBeInTheDocument();
    expect(within(wall).getByText("0.85")).toBeInTheDocument();
    expect(within(wall).getByText("Σ 20.0 GiB")).toBeInTheDocument();
    expect(within(wall).getByText("14d 5h")).toBeInTheDocument();

    // 3. 筛选芯片：高负载只保留 Singapore-Edge
    await user.click(within(wall).getByRole("button", { name: /高负载/ }));
    expect(within(wall).getByText("Singapore-Edge")).toBeInTheDocument();
    expect(within(wall).queryByText("Tokyo-Hub")).not.toBeInTheDocument();

    // 回到全部并切换为高密度列表视图，偏好写入 aircli.overview.host-view
    await user.click(within(wall).getByRole("button", { name: /全部/ }));
    await user.click(within(wall).getByRole("button", { name: "高密度列表视图" }));
    expect(localStorage.getItem(STORAGE_KEYS.overviewHostView)).toBe("list");
    expect(wall.querySelector("[data-host-list]")).toBeTruthy();

    // 4. 收藏主机并按收藏筛选
    const [firstFav] = within(wall).getAllByRole("button", { name: "收藏主机" });
    expect(firstFav).toBeDefined();
    if (firstFav) await user.click(firstFav);
    const filterGroup = within(wall).getByRole("group", { name: "主机状态筛选" });
    await user.click(within(filterGroup).getByRole("button", { name: /收藏/ }));
    expect(wall.querySelectorAll("[data-host-row]").length).toBe(1);

    // 5. 底部待处理事项带出现且可折叠
    const attention = screen.getByRole("region", { name: "待处理事项" });
    expect(within(attention).getByText("主机离线：Frankfurt-Edge")).toBeInTheDocument();
    expect(within(attention).getByText("服务异常：worker")).toBeInTheDocument();
    expect(within(attention).getByText("证书即将到期：soon.example")).toBeInTheDocument();
    const toggle = within(attention).getByRole("button", { name: /待处理事项/ });
    await user.click(toggle);
    expect(within(attention).queryByText("主机离线：Frankfurt-Edge")).not.toBeInTheDocument();
  });

  it("世界小地图点击地区信标可联动筛选主机墙，且离线主机绝不显示陈旧伪遥测百分比", async () => {
    const user = userEvent.setup();
    const t = now();
    const fleetSource = createTestFleetSource({
      hub: { ...SAMPLE_HUB, nodeId: "hub-tokyo" },
      nodes: [
        sampleNode({
          id: "hub-tokyo",
          name: "Tokyo-Hub",
          status: "online",
          labels: { country: "JP", os: "Ubuntu 24.04" },
        }),
        sampleNode({
          id: "edge-fukuoka",
          name: "Fukuoka-Edge",
          status: "offline",
          labels: { region: "fukuoka", os: "Debian 12" },
        }),
        sampleNode({
          id: "edge-sg",
          name: "Singapore-Edge",
          status: "online",
          labels: { country: "SG", os: "Alpine 3.20" },
        }),
      ],
    });

    // 故意给离线主机也塞一条陈旧遥测样本，验证卡片绝不误显示 9.9%
    const samples: NodeTelemetrySnapshot[] = [
      {
        node_id: "hub-tokyo",
      online: true,
        ts: t,
        cpu_percent: 42.3,
        load1: 1.51,
        load5: 1.4,
        load15: 1.3,
        mem_used_bytes: 8 * 1024 ** 3,
        mem_total_bytes: 16 * 1024 ** 3,
        swap_used_bytes: 0,
        swap_total_bytes: 0,
        disk_used_bytes: 120 * 1024 ** 3,
        disk_total_bytes: 250 * 1024 ** 3,
        net_rx_bps: 1024 * 1024 * 2,
        net_tx_bps: 1024 * 1024,
        net_rx_total_bytes: 8 * 1024 ** 3,
        net_tx_total_bytes: 4 * 1024 ** 3,
        uptime_sec: 86_400 * 14,
      },
      {
        node_id: "edge-fukuoka",
      online: true,
        ts: t - 3600,
        cpu_percent: 9.9,
        load1: 0.36,
        load5: 0.3,
        load15: 0.2,
        mem_used_bytes: 6 * 1024 ** 3,
        mem_total_bytes: 16 * 1024 ** 3,
        swap_used_bytes: 0,
        swap_total_bytes: 0,
        disk_used_bytes: 178 * 1024 ** 3,
        disk_total_bytes: 250 * 1024 ** 3,
        net_rx_bps: 1024 * 1024 * 4,
        net_tx_bps: 1024 * 1024 * 2,
        net_rx_total_bytes: 20 * 1024 ** 3,
        net_tx_total_bytes: 6 * 1024 ** 3,
        uptime_sec: 86_400 * 2,
      },
    ];

    await renderRoute("/overview", {
      accessSource: fullAccess(),
      client: makeTelemetryClient(samples),
      fleetSource,
    });

    const wall = await screen.findByRole("region", { name: "全部主机态势墙" });
    await waitFor(() => {
      expect(within(wall).getByText("Fukuoka-Edge")).toBeInTheDocument();
    });
    // 离线主机不显示陈旧 9.9%
    expect(wall.textContent).not.toContain("9.9%");
    expect(wall.textContent).toContain("42.3%");

    // 点击世界小地图上的新加坡信标，只保留新加坡主机并显示地区筛选芯片
    const sgPin = await screen.findByRole("button", { name: /新加坡/ });
    await user.click(sgPin);
    await waitFor(() => {
      expect(within(wall).getByText("Singapore-Edge")).toBeInTheDocument();
      expect(within(wall).queryByText("Tokyo-Hub")).not.toBeInTheDocument();
      expect(within(wall).getByRole("button", { name: "清除地区筛选" })).toBeInTheDocument();
    });

    // 一键清除地区筛选恢复全部主机
    await user.click(within(wall).getByRole("button", { name: "清除地区筛选" }));
    await waitFor(() => {
      expect(within(wall).getByText("Tokyo-Hub")).toBeInTheDocument();
    });
  });

  it("所有指标健康时底部不渲染待处理事项占位卡", async () => {
    const t = now();
    await renderRoute("/overview", {
      accessSource: fullAccess(),
      client: makeTelemetryClient([]),
      fleetSource: createTestFleetSource({
        nodes: [
          sampleNode({ id: "n1", name: "alpha", status: "online" }),
          sampleNode({ id: "n2", name: "beta", status: "online" }),
        ],
      }),
      certSource: createTestCertSource([siteCert({ name: "ok.example", notAfter: t + 90 * 86_400 })]),
      servicesSource: createTestServicesSource({ services: [service({ name: "api", phase: "running" })] }),
      discoverySource: createTestDiscoverySource({ findings: [] }),
      notificationSource: createTestNotificationSource([]),
    });

    await screen.findByText("alpha");
    expect(screen.queryByRole("region", { name: "待处理事项" })).not.toBeInTheDocument();
  });

  it("1 → N 平滑演进：单主机无 ?view=all 时自动直达单机工作区；携带 ?view=all 时停留在全局态势墙", async () => {
    const singleNodeSource = createTestFleetSource({
      nodes: [sampleNode({ id: "only-host", name: "Solo-Host", status: "online" })],
    });

    // 无 ?view=all -> 自动跳转到 /hosts/only-host（渲染单机详情）
    const r1 = await renderRoute("/overview", {
      accessSource: fullAccess(),
      client: makeTelemetryClient([]),
      fleetSource: singleNodeSource,
    });
    expect(await screen.findByRole("heading", { name: "Solo-Host" }, { timeout: 5000 })).toBeInTheDocument();
    r1.unmount();

    // 携带 ?view=all -> 停留在全局态势墙并展示该主机卡片
    await renderRoute("/overview?view=all", {
      accessSource: fullAccess(),
      client: makeTelemetryClient([]),
      fleetSource: singleNodeSource,
    });
    const wall = await screen.findByRole("region", { name: "全部主机态势墙" });
    expect(await within(wall).findByText("Solo-Host")).toBeInTheDocument();
  });
  it("单机模式（hub.mode === off）：直接渲染 node.list 本机一等节点，显示真实主机名、地区与 OS，绝不误标 Hub 皇冠", async () => {
    const localNode = sampleNode({
      id: "local",
      name: "aircreach-tokyo-server",
      status: "online",
      labels: { role: "standalone", os: "Ubuntu 24.04", arch: "arm64" },
    });
    await renderRoute("/overview", {
      accessSource: fullAccess(),
      client: makeTelemetryClient([]),
      fleetSource: createTestFleetSource({ hub: { ...SAMPLE_HUB, mode: "off", nodeId: "" }, nodes: [localNode] }),
    });
    const wall = await screen.findByRole("region", { name: "全部主机态势墙" });
    const card = await waitFor(() => {
      const el = wall.querySelector('[data-host-card="local"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(within(card).getByText("aircreach-tokyo-server")).toBeInTheDocument();
    expect(within(card).getByText("东京")).toBeInTheDocument();
    expect(within(card).getByText("Ubuntu 24.04")).toBeInTheDocument();
    expect(within(card).getByText("arm64")).toBeInTheDocument();
    expect(card.querySelector("[data-hub-crown]")).toBeNull();
    expect(screen.queryByText("尚未接入主机")).not.toBeInTheDocument();
  });

  it("单机模式首页本机卡片只消费 node_id=local 的 Sentinel 遥测样本", async () => {
    const t = now();
    const localSample = (id: string, cpu: number): NodeTelemetrySnapshot => ({
      node_id: id,
      online: true,
      ts: t,
      cpu_percent: cpu,
      load1: 0.4,
      load5: 0.3,
      load15: 0.2,
      mem_used_bytes: 2 * 1024 ** 3,
      mem_total_bytes: 8 * 1024 ** 3,
      swap_used_bytes: 0,
      swap_total_bytes: 0,
      disk_used_bytes: 10 * 1024 ** 3,
      disk_total_bytes: 40 * 1024 ** 3,
      net_rx_bps: 2048,
      net_tx_bps: 1024,
      net_rx_total_bytes: 3 * 1024 ** 3,
      net_tx_total_bytes: 2 * 1024 ** 3,
      uptime_sec: 3600,
    });
    const localNode = sampleNode({
      id: "local",
      name: "aircreach-tokyo-server",
      status: "online",
      labels: { role: "standalone", os: "Ubuntu 24.04", arch: "arm64" },
    });
    const standalone = () => createTestFleetSource({ hub: { ...SAMPLE_HUB, mode: "off", nodeId: "" }, nodes: [localNode] });

    const r1 = await renderRoute("/overview", {
      accessSource: fullAccess(),
      client: makeTelemetryClient([localSample("local", 42.5)]),
      fleetSource: standalone(),
    });
    let card = await waitFor(() => {
      const el = document.querySelector('[data-host-card="local"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    await waitFor(() => expect(card.textContent).toContain("42.5%"));
    r1.unmount();

    // 其它 node_id 的样本不属于本机：卡片保持「—」，不借用别人的样本
    await renderRoute("/overview", {
      accessSource: fullAccess(),
      client: makeTelemetryClient([localSample("node-7f3a", 77.7)]),
      fleetSource: standalone(),
    });
    card = await waitFor(() => {
      const el = document.querySelector('[data-host-card="local"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(card.textContent).not.toContain("77.7%");
  });
});

describe("首页加载骨架屏", () => {
  it("节点数据首次 pending 且尚无缓存主机时渲染 1:1 HostGridSkeleton 而非品牌加载器", async () => {
    const pendingNodes = createTestFleetSource({ hub: { ...SAMPLE_HUB, nodeId: "hub-tokyo" }, nodes: [] });
    pendingNodes.list = () => new Promise(() => {});
    const { container } = await renderRoute("/overview", {
      accessSource: fullAccess(),
      fleetSource: pendingNodes,
      client: makeTelemetryClient([]),
    });
    await waitFor(() => expect(container.querySelector("[data-skeleton-variant='host-grid']")).not.toBeNull());
    expect(container.querySelector("[data-loading-primitive='brand']")).toBeNull();
  });
});
