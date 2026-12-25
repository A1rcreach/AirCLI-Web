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

describe("主机接入导航拆分", () => {
  const sidebar = () => document.querySelector('[data-part="sidebar"]') as HTMLElement;

  it("治理侧栏把主机名录 / 接入向导 / 加入令牌拆为独立项，页面不再有胶囊 Tab", async () => {
    await renderRoute("/governance/enroll/setup", { fleetSource: createTestFleetSource(), accessSource: access() });
    const nav = await screen.findByRole("heading", { level: 1, name: "接入向导" });
    expect(nav).toBeTruthy();
    const links = within(sidebar()).getAllByRole("link").map((a) => [a.textContent?.trim(), a.getAttribute("href")]);
    expect(links).toEqual(
      expect.arrayContaining([
        ["主机名录", "/governance/enroll"],
        ["接入向导", "/governance/enroll/setup"],
        ["加入令牌", "/governance/enroll/tokens"],
      ]),
    );
    expect(within(sidebar()).queryByRole("link", { name: "主机接入" })).toBeNull();
    expect(within(sidebar()).getByRole("link", { name: "接入向导" }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("navigation", { name: "主机分区" })).toBeNull();
    expect(document.querySelector('a[href="/governance/enroll/tokens"][role="tab"]')).toBeNull();
  });

  it("只有读名录权限时，加入令牌与接入向导侧栏项不可进入，直达令牌页显示无权", async () => {
    const listOnly = createTestFactSource({ ops: { "node.list": verdict(true, "read", "standard") } });
    await renderRoute("/governance/enroll", { fleetSource: createTestFleetSource(), accessSource: listOnly });
    expect(await screen.findByRole("heading", { level: 1, name: "主机名录" })).toBeTruthy();
    for (const name of ["加入令牌", "接入向导"]) {
      const item = within(sidebar()).getByText(name).closest("a, [aria-disabled], li");
      expect(item?.closest("a")).toBeNull();
    }
  });

  it("只有读名录权限直达加入令牌页时被门禁拦截", async () => {
    const listOnly = createTestFactSource({ ops: { "node.list": verdict(true, "read", "standard") } });
    await renderRoute("/governance/enroll/tokens", { fleetSource: createTestFleetSource(), accessSource: listOnly });
    expect(await screen.findByText("无权查看")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "签发令牌" })).toBeNull();
  });
});
