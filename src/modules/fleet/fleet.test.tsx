import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestFleetSource } from "./testing";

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
    const fleetSource = createTestFleetSource();
    await renderRoute("/governance/enroll", { fleetSource, accessSource: access() });
    expect(await screen.findByText("已启用")).toBeTruthy();
    expect(screen.getByText("edge-a")).toBeTruthy();
    expect(screen.getByText("edge-b")).toBeTruthy();
    expect(screen.getAllByText("快照可能过期").length).toBeGreaterThan(0);
  });
});

describe("加入令牌", () => {
  it("创建后明文只出现一次，列表不含密钥", async () => {
    const user = userEvent.setup();
    const fleetSource = createTestFleetSource();
    await renderRoute("/governance/enroll/tokens", { fleetSource, accessSource: access() });
    await user.click(await screen.findByRole("button", { name: "签发令牌" }));
    const dlg = await screen.findByRole("dialog");
    await user.click(within(dlg).getByRole("button", { name: "签发令牌" }));
    expect(await screen.findByText("JOIN-SECRET-ONCE")).toBeTruthy();
    expect(fleetSource.lastCreatedToken?.token).toBe("JOIN-SECRET-ONCE");
    await user.click(screen.getByRole("button", { name: "我已保存，关闭" }));
    await waitFor(() => expect(screen.queryByText("JOIN-SECRET-ONCE")).toBeNull());
  });
});
