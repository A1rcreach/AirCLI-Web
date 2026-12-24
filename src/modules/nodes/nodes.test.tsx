import { describe, expect, it } from "vitest";
import { createControlNodesSource } from "./source";
import { createFakeTransport } from "../../testing/fake-transport";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestNodesSource, sampleNode, SAMPLE_HUB } from "./testing";
import { jobReallySucceeded, restoreReadyToConfirm } from "./model";
import type { RestoreJob } from "./source";
import type { AppClient } from "../../api";
import type { NodeTelemetrySnapshot, TelemetrySeriesPoint } from "../../contract/contract";

const NODE_OPS = Object.fromEntries(
  [
    "node.list",
    "node.show",
    "node.hub.status",
    "node.hub.enable",
    "node.hub.disable",
    "node.token.list",
    "node.token.create",
    "node.token.revoke",
    "node.enroll",
    "node.sync.list",
    "node.sync.show",
    "node.sync.create",
    "node.restore.list",
    "node.restore.show",
    "node.restore.create",
    "node.restore.cancel",
    "node.desired.submit",
    "service.restore",
  ].map((op) => [
    op,
    verdict(
      true,
      op.endsWith(".list") || op.endsWith(".show") || op.endsWith(".status") ? "read" : "write",
      // 测试里令牌创建用 none，避免再点确认气泡；吊销/恢复仍走 critical
      op === "node.token.create" ? "none" : op.includes("revoke") || op === "service.restore" ? "critical" : "standard",
    ),
  ]),
);

function access() {
  return createTestFactSource({ ops: NODE_OPS });
}

describe("节点名录", () => {
  it("展示 Hub 状态与节点；离线节点标明快照可能过期", async () => {
    const nodesSource = createTestNodesSource();
    await renderRoute("/governance/enroll", { nodesSource, accessSource: access() });
    expect(await screen.findByText("已启用")).toBeTruthy();
    expect(screen.getByText("edge-a")).toBeTruthy();
    expect(screen.getByText("edge-b")).toBeTruthy();
    expect(screen.getAllByText("快照可能过期").length).toBeGreaterThan(0);
  });
});

describe("加入令牌", () => {
  it("创建后明文只出现一次，列表不含密钥", async () => {
    const user = userEvent.setup();
    const nodesSource = createTestNodesSource();
    await renderRoute("/governance/enroll/tokens", { nodesSource, accessSource: access() });
    await user.click(await screen.findByRole("button", { name: "签发令牌" }));
    const dlg = await screen.findByRole("dialog");
    await user.click(within(dlg).getByRole("button", { name: "签发令牌" }));
    expect(await screen.findByText("JOIN-SECRET-ONCE")).toBeTruthy();
    expect(nodesSource.lastCreatedToken?.token).toBe("JOIN-SECRET-ONCE");
    await user.click(screen.getByRole("button", { name: "我已保存，关闭" }));
    await waitFor(() => expect(screen.queryByText("JOIN-SECRET-ONCE")).toBeNull());
  });
});

describe("同步成功判定", () => {
  it("jobReallySucceeded 要求每个目标 applied", () => {
    expect(jobReallySucceeded("succeeded", [{ phase: "applied" }, { phase: "applied" }])).toBe(true);
    expect(jobReallySucceeded("succeeded", [{ phase: "applied" }, { phase: "staged" }])).toBe(false);
    expect(jobReallySucceeded("succeeded", [])).toBe(false);
  });

  it("详情在未全部 applied 时不把 Hub 记账当成功", async () => {
    const nodesSource = createTestNodesSource({
      syncs: [
        {
          id: "sync-1",
          sourceNodeId: "n1",
          targets: ["n2"],
          objects: [{ kind: "service", name: "web" }],
          conflict: "reject",
          phase: "succeeded",
          error: "",
          createdBy: "admin",
          createdAt: 1,
          updatedAt: 2,
          payloadSha256: "aa",
          targetResults: [{ nodeId: "n2", phase: "staged", error: "", updatedAt: 2 }],
        },
      ],
    });
    await renderRoute("/hosts/local/sync/sync-1", { nodesSource, accessSource: access() });
    expect(await screen.findByText("未全部应用")).toBeTruthy();
    expect(screen.getByText(/不以 Hub 单方记账为准/)).toBeTruthy();
  });
});

describe("异地恢复确认", () => {
  it("本机即目标且 staged 时提供 service.restore 确认", async () => {
    const job: RestoreJob = {
      id: "rst-1",
      sourceNodeId: "n1",
      targetNodeId: "hub-1",
      serviceName: "web",
      archive: "web-1.tgz",
      contentSha256: "deadbeef",
      remaps: [{ run_as_user: "1000", run_as_group: "1000", path_from: "/a", path_to: "/b", port_from: 80, port_to: 8080 }],
      phase: "prepared",
      error: "",
      createdBy: "admin",
      createdAt: 1,
      updatedAt: 2,
      targetResults: [{ nodeId: "hub-1", phase: "staged", error: "", updatedAt: 2 }],
    };
    const nodesSource = createTestNodesSource({ hub: SAMPLE_HUB, restores: [job] });
    await renderRoute("/hosts/local/restore/rst-1", { nodesSource, accessSource: access() });
    expect(await screen.findByRole("button", { name: /确认恢复（本机即目标）/ })).toBeTruthy();
    expect(screen.getByText(/服务保持停止/)).toBeTruthy();
  });

  it("本机不是目标时只展示在目标确认的说明", async () => {
    const job: RestoreJob = {
      id: "rst-2",
      sourceNodeId: "n1",
      targetNodeId: "n2",
      serviceName: "api",
      archive: "api-1.tgz",
      contentSha256: "cafe",
      remaps: [{ run_as_user: "0", run_as_group: "0", path_from: "", path_to: "", port_from: 0, port_to: 0 }],
      phase: "prepared",
      error: "",
      createdBy: "admin",
      createdAt: 1,
      updatedAt: 2,
      targetResults: [{ nodeId: "n2", phase: "staged", error: "", updatedAt: 2 }],
    };
    const nodesSource = createTestNodesSource({ hub: SAMPLE_HUB, restores: [job], nodes: [sampleNode({ id: "n2", name: "edge-b" })] });
    await renderRoute("/hosts/local/restore/rst-2", { nodesSource, accessSource: access() });
    expect(await screen.findByText("请在目标主机确认")).toBeTruthy();
    expect(screen.getByText(/airctl service restore api/)).toBeTruthy();
  });
});

describe("异地恢复状态语义", () => {
  it("committing 且目标 staged 时显示等待确认，不显示已恢复", async () => {
    const job: RestoreJob = {
      id: "rst-commit",
      sourceNodeId: "n1",
      targetNodeId: "hub-1",
      serviceName: "web",
      archive: "web-1.tgz",
      contentSha256: "deadbeef",
      remaps: [{ run_as_user: "1000", run_as_group: "1000", path_from: "", path_to: "", port_from: 0, port_to: 0 }],
      phase: "committing",
      error: "",
      createdBy: "admin",
      createdAt: 1,
      updatedAt: 2,
      targetResults: [{ nodeId: "hub-1", phase: "staged", error: "", updatedAt: 2 }],
    };
    expect(restoreReadyToConfirm(job.phase, job.targetResults)).toBe(true);
    expect(jobReallySucceeded(job.phase, job.targetResults)).toBe(false);
    const nodesSource = createTestNodesSource({ hub: SAMPLE_HUB, restores: [job] });
    await renderRoute("/hosts/local/restore/rst-commit", { nodesSource, accessSource: access() });
    expect(await screen.findByText("等待目标确认")).toBeTruthy();
    expect(screen.getAllByText(/归档已在目标暂存/).length).toBeGreaterThan(0);
    expect(screen.queryByText("已确认恢复")).toBeNull();
    expect(screen.getByRole("button", { name: /确认恢复（本机即目标）/ })).toBeTruthy();
  });

  it("确认失败后目标仍 staged 时提示可重试", async () => {
    const job: RestoreJob = {
      id: "rst-retry",
      sourceNodeId: "n1",
      targetNodeId: "hub-1",
      serviceName: "web",
      archive: "web-1.tgz",
      contentSha256: "deadbeef",
      remaps: [{ run_as_user: "1000", run_as_group: "1000", path_from: "", path_to: "", port_from: 0, port_to: 0 }],
      phase: "committing",
      error: "",
      createdBy: "admin",
      createdAt: 1,
      updatedAt: 2,
      targetResults: [{ nodeId: "hub-1", phase: "staged", error: "confirm refused", updatedAt: 2 }],
    };
    const nodesSource = createTestNodesSource({ hub: SAMPLE_HUB, restores: [job] });
    await renderRoute("/hosts/local/restore/rst-retry", { nodesSource, accessSource: access() });
    expect(await screen.findByText("confirm refused")).toBeTruthy();
    expect(screen.getAllByText(/可以重试/).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /确认恢复（本机即目标）/ })).toBeTruthy();
  });

  it("已取消任务显示为已取消", async () => {
    const job: RestoreJob = {
      id: "rst-cancel",
      sourceNodeId: "n1",
      targetNodeId: "n2",
      serviceName: "api",
      archive: "api-1.tgz",
      contentSha256: "cafe",
      remaps: [{ run_as_user: "0", run_as_group: "0", path_from: "", path_to: "", port_from: 0, port_to: 0 }],
      phase: "cancelled",
      error: "",
      createdBy: "admin",
      createdAt: 1,
      updatedAt: 2,
      targetResults: [{ nodeId: "n2", phase: "staged", error: "", updatedAt: 2 }],
    };
    const nodesSource = createTestNodesSource({ hub: SAMPLE_HUB, restores: [job] });
    await renderRoute("/hosts/local/restore/rst-cancel", { nodesSource, accessSource: access() });
    expect(await screen.findByText("已取消")).toBeTruthy();
    expect(screen.getByText("任务已取消")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /确认恢复/ })).toBeNull();
  });
});

describe("Desired 步骤表单", () => {
  it("默认不是提交即失败的 example JSON，而是步骤表单", async () => {
    const nodesSource = createTestNodesSource();
    await renderRoute("/hosts/n1", { nodesSource, accessSource: access() });
    expect(await screen.findByText("签名期望")).toBeTruthy();
    expect(screen.queryByText("意图步骤")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "编辑期望" }));
    expect(await screen.findByText("意图步骤")).toBeTruthy();
    expect(screen.getByText("步骤 1")).toBeTruthy();
    expect(screen.queryByDisplayValue('{"example":true}')).toBeNull();
    expect(screen.getByRole("button", { name: "添加步骤" })).toBeTruthy();
  });
});

function localTargetJob(target: string): RestoreJob {
  return {
    id: "rst-local",
    sourceNodeId: "n1",
    targetNodeId: target,
    serviceName: "web",
    archive: "web-1.tgz",
    contentSha256: "deadbeef",
    remaps: [{ run_as_user: "1000", run_as_group: "1000", path_from: "", path_to: "", port_from: 0, port_to: 0 }],
    phase: "committing",
    error: "",
    createdBy: "admin",
    createdAt: 1,
    updatedAt: 2,
    targetResults: [{ nodeId: target, phase: "staged", error: "", updatedAt: 2 }],
  };
}

describe("本机即目标的判定", () => {
  it("Hub 状态的本机节点编号不是 hub-1 时，仍按编号相等识别本机目标", async () => {
    const nodesSource = createTestNodesSource({ hub: { ...SAMPLE_HUB, nodeId: "node-7f3a" }, restores: [localTargetJob("node-7f3a")] });
    await renderRoute("/hosts/local/restore/rst-local", { nodesSource, accessSource: access() });
    expect(await screen.findByRole("button", { name: /确认恢复（本机即目标）/ })).toBeTruthy();
  });

  it("Hub 状态的本机节点编号不是 hub-1 且目标是别的节点时，只给在目标确认的说明", async () => {
    const nodesSource = createTestNodesSource({ hub: { ...SAMPLE_HUB, nodeId: "node-7f3a" }, restores: [localTargetJob("hub-1")] });
    await renderRoute("/hosts/local/restore/rst-local", { nodesSource, accessSource: access() });
    expect(await screen.findByText("请在目标主机确认")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /确认恢复（本机即目标）/ })).toBeNull();
  });

  it("本机已登记到别的 Hub（Hub 未启用）时，即便编号相同也不算本机 Hub 目标", async () => {
    const nodesSource = createTestNodesSource({ hub: { ...SAMPLE_HUB, mode: "off", nodeId: "node-7f3a" }, restores: [localTargetJob("node-7f3a")] });
    await renderRoute("/hosts/local/restore/rst-local", { nodesSource, accessSource: access() });
    expect(await screen.findByText("请在目标主机确认")).toBeTruthy();
  });
});

describe("节点库存快照", () => {
  it("按服务清单结构化展示名称、相位、服务目录位置、运行时与端口", async () => {
    const nodesSource = createTestNodesSource({
      inventory: () =>
        JSON.stringify({
          services: [
            { name: "web", home: "apps", group: "edge", runtime: "docker", origin: "managed", installed: true, phase: "running", ports: [8080] },
            { name: "cron", runtime: "systemd", origin: "registered", installed: false },
          ],
        }),
    });
    await renderRoute("/hosts/n1", { nodesSource, accessSource: access() });
    expect(await screen.findByText("web")).toBeTruthy();
    expect(screen.getByText("运行中")).toBeTruthy();
    expect(screen.getByText(":8080")).toBeTruthy();
    expect(screen.getByText("apps / edge")).toBeTruthy();
    expect(screen.getByText("cron")).toBeTruthy();
    expect(screen.getByText("未安装")).toBeTruthy();
    expect(screen.getByText("2 个服务")).toBeTruthy();
    expect(screen.queryByText(/"services"/)).toBeNull();
  });

  it("快照不是合法 JSON 时给出无法解析提示", async () => {
    const nodesSource = createTestNodesSource({ inventory: () => "{not json" });
    await renderRoute("/hosts/n1", { nodesSource, accessSource: access() });
    expect(await screen.findByText(/无法解析这台主机上报的库存快照/)).toBeTruthy();
    expect(screen.getByText("签名期望")).toBeTruthy();
  });

  it("旧格式（services 为字符串数组）视为格式不符", async () => {
    const nodesSource = createTestNodesSource({ inventory: () => JSON.stringify({ services: ["web", "api"], runtime: "docker" }) });
    await renderRoute("/hosts/n1", { nodesSource, accessSource: access() });
    expect(await screen.findByText(/无法解析这台主机上报的库存快照/)).toBeTruthy();
  });

  it("从未上报时显示尚无库存报告", async () => {
    const nodesSource = createTestNodesSource({ nodes: [sampleNode({ id: "n1", name: "edge-a", inventoryAsOf: 0 })], inventory: () => "" });
    await renderRoute("/hosts/n1", { nodesSource, accessSource: access() });
    expect(await screen.findByText("尚无库存报告")).toBeTruthy();
    expect(screen.queryByText(/无法解析/)).toBeNull();
  });
});

describe("加入 Hub 页状态", () => {
  it("本机是 Hub 时说明需先关闭 Hub，不显示登记表单，也不显示本机已登记", async () => {
    const nodesSource = createTestNodesSource({ hub: SAMPLE_HUB });
    await renderRoute("/governance/enroll/setup", { nodesSource, accessSource: access() });
    expect(await screen.findByText("本机正在作为 Hub 运行")).toBeTruthy();
    expect(screen.getByText(/需先在名录页关闭本机 Hub/)).toBeTruthy();
    expect(screen.queryByText("本机已登记")).toBeNull();
    expect(screen.queryByRole("button", { name: "登记" })).toBeNull();
  });

  it("本机已登记到别的 Hub 时显示本机已登记，不显示登记表单", async () => {
    const nodesSource = createTestNodesSource({
      hub: { mode: "off", nodeId: "spoke-9", hubEndpoint: "192.0.2.1:7443", heartbeatSec: 30, offlineSec: 90, caFingerprint: "ab".repeat(32) },
    });
    await renderRoute("/governance/enroll/setup", { nodesSource, accessSource: access() });
    expect(await screen.findByText("本机已登记")).toBeTruthy();
    expect(screen.getByText("spoke-9")).toBeTruthy();
    expect(screen.getByText(/退出当前登记/)).toBeTruthy();
    expect(screen.queryByText("本机正在作为 Hub 运行")).toBeNull();
    expect(screen.queryByRole("button", { name: "登记" })).toBeNull();
  });

  it("既不是 Hub 也未登记时显示登记表单", async () => {
    const nodesSource = createTestNodesSource({
      hub: { mode: "off", nodeId: "", hubEndpoint: "", heartbeatSec: 30, offlineSec: 90, caFingerprint: "" },
    });
    await renderRoute("/governance/enroll/setup", { nodesSource, accessSource: access() });
    expect(await screen.findByRole("button", { name: /登记/ })).toBeTruthy();
    expect(screen.getByText("用 Hub 的地址、平台 CA 指纹与加入令牌把本机登记为主机。")).toBeTruthy();
    expect(screen.queryByText("本机已登记")).toBeNull();
    expect(screen.queryByText("本机正在作为 Hub 运行")).toBeNull();
  });
});

describe("单机概览遥测页 Bento 与 KPI 视觉层", () => {
  it("展示顶部四联 KPI 磁贴、硬件/网络 Bento 规格卡与遥测时间窗切换器", async () => {
    const user = userEvent.setup();
    const nodesSource = createTestNodesSource({
      nodes: [
        sampleNode({
          id: "n-tokyo",
          name: "Tokyo-Hub",
          status: "online",
          labels: { country: "JP", os: "Ubuntu 24.04", arch: "arm64", cpu: "Neoverse-N1 (4 vCPU)" },
          hostCapabilities: [{ kind: "docker", state: "ready" }, { kind: "systemd", state: "ready" }], hostCapabilitiesAsOf: 1, hostCapabilitiesStale: false,
        }),
      ],
    });
    await renderRoute("/hosts/n-tokyo", { nodesSource, accessSource: access() });
    expect(await screen.findByRole("heading", { name: "Tokyo-Hub" })).toBeTruthy();
    expect(screen.getByText("CPU 与负载")).toBeTruthy();
    expect(screen.getByText("内存占用")).toBeTruthy();
    expect(screen.getByText("磁盘使用")).toBeTruthy();
    expect(screen.getByText("运行时长与网速")).toBeTruthy();
    expect(screen.getByText("硬件与系统规格")).toBeTruthy();
    expect(screen.getByText("网络、能力与控制面")).toBeTruthy();
    expect(screen.getByText("Neoverse-N1 (4 vCPU)")).toBeTruthy();

    const winGroup = screen.getByRole("group", { name: "选择遥测时间窗" });
    const btn6h = within(winGroup).getByRole("button", { name: "6h" });
    await user.click(btn6h);
    expect(btn6h).toHaveAttribute("aria-pressed", "true");
  });
});

describe("单机与集群 /hosts/local 主机详情", () => {
  it("单机模式（HubOff，node.list=[]）打开 /hosts/local 正常渲染，不报 404 且不展示集群专属卡片", async () => {
    const nodesSource = createTestNodesSource({
      hub: { mode: "off", nodeId: "", hubEndpoint: "", heartbeatSec: 30, offlineSec: 90, caFingerprint: "" },
      nodes: [],
    });
    await renderRoute("/hosts/local", { nodesSource, accessSource: access() });
    expect(await screen.findByRole("heading", { name: "localhost" })).toBeTruthy();
    expect(screen.queryByText(/渲染或加载时出错/)).toBeNull();
    expect(screen.getByRole("button", { name: "改名与标签" })).toBeTruthy();
    expect(screen.queryByText("签名期望")).toBeNull();
    expect(screen.queryByText("危险操作")).toBeNull();
  });

  it("集群模式（HubOn）打开 /hosts/local 解析为本机 Hub 节点，并以 node.show 代次展示签名期望", async () => {
    const hubNode = sampleNode({ id: "hub-1", name: "localhost", labels: { role: "hub" }, appliedGeneration: 2, pendingGeneration: 3 });
    const nodesSource = createTestNodesSource({
      hub: SAMPLE_HUB,
      nodes: [hubNode],
    });
    await renderRoute("/hosts/local", { nodesSource, accessSource: access() });
    expect(await screen.findByRole("heading", { name: "localhost" })).toBeTruthy();
    expect(screen.queryByText(/渲染或加载时出错/)).toBeNull();
    expect(screen.getByText("签名期望")).toBeTruthy();
    expect(screen.getByText("已应用代次")).toBeTruthy();
    expect(screen.getByText("待应用代次")).toBeTruthy();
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
    const nodesSource = createTestNodesSource({
      hub: { mode: "off", nodeId: "", hubEndpoint: "", heartbeatSec: 30, offlineSec: 90, caFingerprint: "" },
      nodes: [],
    });
    await renderRoute("/hosts/local", { nodesSource, accessSource: access(), client });
    expect(await screen.findByRole("heading", { name: "localhost" })).toBeTruthy();
    await waitFor(() => expect(seriesParams).toContainEqual({ node_id: "local" }));
    expect(seriesParams.every((p) => (p as { node_id?: string }).node_id === "local")).toBe(true);
    await waitFor(() => expect(screen.getByText("负载 1.25 · 0.75 · 0.50")).toBeTruthy());
    expect(screen.queryByText("正在等待主机遥测采样…")).toBeNull();
  });

  it("真实数据源 show(\"local\") 调用 node.show { id: \"local\" } 且不暴露任何 internal op 调用", async () => {
    const called: { op: string; params: unknown }[] = [];
    const transport = createFakeTransport((op, params) => {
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
    }, { fingerprint: "fp" });
    const src = createControlNodesSource(transport);
    const res = await src.show("local");
    expect(res.node.id).toBe("local");
    expect(res.node.name).toBe("box-1");
    expect(res.node.hostCapabilitiesStale).toBe(true);
    expect(res.node.hostCapabilitiesAsOf).toBe(0);
    expect(called).toEqual([{ op: "node.show", params: { id: "local" } }]);
    expect("getDesired" in src).toBe(false);
  });
});
