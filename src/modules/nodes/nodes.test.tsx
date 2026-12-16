import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestNodesSource, sampleNode, SAMPLE_HUB } from "./testing";
import { jobReallySucceeded, restoreReadyToConfirm } from "./model";
import type { RestoreJob } from "./source";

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
    "node.desired.get",
    "node.desired.submit",
    "service.restore",
  ].map((op) => [
    op,
    verdict(
      true,
      op.endsWith(".list") || op.endsWith(".show") || op.endsWith(".status") || op.endsWith(".get") ? "read" : "write",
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
    await renderRoute("/nodes", { nodesSource, accessSource: access() });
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
    await renderRoute("/nodes/tokens", { nodesSource, accessSource: access() });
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
    await renderRoute("/nodes/sync/sync-1", { nodesSource, accessSource: access() });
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
    await renderRoute("/nodes/restore/rst-1", { nodesSource, accessSource: access() });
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
    await renderRoute("/nodes/restore/rst-2", { nodesSource, accessSource: access() });
    expect(await screen.findByText("请在目标节点确认")).toBeTruthy();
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
    await renderRoute("/nodes/restore/rst-commit", { nodesSource, accessSource: access() });
    expect(await screen.findByText("等待目标确认")).toBeTruthy();
    expect(screen.getByText(/归档已在目标暂存/)).toBeTruthy();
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
    await renderRoute("/nodes/restore/rst-retry", { nodesSource, accessSource: access() });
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
    await renderRoute("/nodes/restore/rst-cancel", { nodesSource, accessSource: access() });
    expect(await screen.findByText("已取消")).toBeTruthy();
    expect(screen.getByText("任务已取消")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /确认恢复/ })).toBeNull();
  });
});

describe("Desired 步骤表单", () => {
  it("默认不是提交即失败的 example JSON，而是步骤表单", async () => {
    const nodesSource = createTestNodesSource();
    await renderRoute("/nodes/n1", { nodesSource, accessSource: access() });
    expect(await screen.findByText("签名期望（Desired）")).toBeTruthy();
    expect(screen.getByText("意图步骤")).toBeTruthy();
    expect(screen.getByText("步骤 1")).toBeTruthy();
    expect(screen.queryByDisplayValue('{"example":true}')).toBeNull();
    expect(screen.getByRole("button", { name: "添加步骤" })).toBeTruthy();
  });
});
