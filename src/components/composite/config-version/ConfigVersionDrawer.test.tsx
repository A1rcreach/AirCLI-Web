import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../../access/testing";
import { ControlError } from "../../../control";
import type { ConfigDiffPlan, ConfigHistoryResult, ConfigVersionResult } from "../../../contract/contract";
import { ConfigVersionDrawer } from "./ConfigVersionDrawer";
import type { ConfigVersionAdapter } from "./types";

const ALLOW_ALL = {
  "gateway.history": verdict(true),
  "gateway.show": verdict(true),
  "gateway.preview": verdict(true),
  "gateway.apply": verdict(true, "write", "none"),
  "gateway.rollback": verdict(true, "write", "none"),
  "service.unit.history": verdict(true),
  "service.unit.show": verdict(true),
  "service.unit.preview": verdict(true),
  "service.unit.apply": verdict(true, "write", "none"),
};

function makePlan(overrides: Partial<ConfigDiffPlan> = {}): ConfigDiffPlan {
  return {
    domain: "gateway",
    target: "gateway",
    expected_revision: 2,
    expected_sha256: "a".repeat(64),
    proposed_sha256: "b".repeat(64),
    changed: true,
    added: 2,
    removed: 1,
    unified_diff: "--- v2\n+++ proposed\n-old\n+new1\n+new2",
    hunks: [
      {
        old_start: 10,
        old_count: 2,
        new_start: 10,
        new_count: 3,
        lines: [
          { kind: "context", text: "example.com {" },
          { kind: "del", text: "  reverse_proxy 127.0.0.1:3000" },
          { kind: "add", text: "  reverse_proxy 127.0.0.1:4000" },
          { kind: "add", text: "  encode gzip" },
        ],
      },
    ],
    risk_level: "high",
    issues: [],
    stateless: true,
    ...overrides,
  };
}

function makeVersion(rev: number, text: string, overrides: Partial<ConfigVersionResult> = {}): ConfigVersionResult {
  return {
    domain: "gateway",
    target: "gateway",
    revision: rev,
    sha256: String(rev).repeat(64).slice(0, 64),
    size: text.length,
    source: rev === 1 ? "apply" : "rollback",
    author: "admin",
    note: "rev " + rev + " note",
    created_at: 1_766_000_000 + rev * 600,
    text,
    ...overrides,
  };
}

describe("ConfigVersionDrawer", () => {
  it("零基线首次预演与提交：展示首次基线徽标并原样透传 expected_revision=0 与 expected_sha256=''", async () => {
    const commitCurrent = vi.fn().mockResolvedValue(undefined);
    const adapter: ConfigVersionAdapter = {
      domain: "gateway",
      targetLabel: "gateway",
      scopeKey: "local:gateway:zero",
      historyOp: "gateway.history",
      previewOp: "gateway.preview",
      writeOp: "gateway.apply",
      rollbackOp: "gateway.rollback",
      fetchHistory: async () => ({ domain: "gateway", target: "gateway", versions: [], total: 0, has_more: false }),
      fetchVersion: async (r) => makeVersion(r, ""),
      fetchPreview: async () => makePlan({ expected_revision: 0, expected_sha256: "", risk_level: "medium" }),
      commitCurrent,
      commitRollback: vi.fn(),
    };

    renderWithProviders(
      <ConfigVersionDrawer open onOpenChange={() => {}} initialTab="preview" adapter={adapter} />,
      { accessSource: createTestFactSource({ ops: ALLOW_ALL }) },
    );

    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByText("首次基线（尚无历史版本）")).toBeTruthy();
    await userEvent.type(within(drawer).getByLabelText("变更备注（可选）"), "首次上线");
    await userEvent.click(within(drawer).getByRole("button", { name: "确认并应用变更" }));

    await waitFor(() => expect(commitCurrent).toHaveBeenCalledTimes(1));
    expect(commitCurrent.mock.calls[0]?.[0]).toMatchObject({ expected_revision: 0, expected_sha256: "" });
    expect(commitCurrent.mock.calls[0]?.[1]).toBe("首次上线");
  });

  it("脱敏、截断与阻断性校验提示：存在 error issue 时禁止提交", async () => {
    const adapter: ConfigVersionAdapter = {
      domain: "gateway",
      targetLabel: "gateway",
      scopeKey: "local:gateway:issues",
      historyOp: "gateway.history",
      previewOp: "gateway.preview",
      writeOp: "gateway.apply",
      fetchHistory: async () => ({ domain: "gateway", target: "gateway", versions: [], total: 0, has_more: false }),
      fetchVersion: async (r) => makeVersion(r, ""),
      fetchPreview: async () =>
        makePlan({
          redacted_lines: 3,
          truncated: true,
          risk_level: "critical",
          issues: [
            { severity: "error", code: "BAD_UPSTREAM", message: "upstream port out of range" },
            { severity: "warning", code: "TLS_SELF_SIGNED", message: "using staging certificate" },
          ],
        }),
      commitCurrent: vi.fn(),
    };

    renderWithProviders(
      <ConfigVersionDrawer open onOpenChange={() => {}} initialTab="preview" adapter={adapter} />,
      { accessSource: createTestFactSource({ ops: ALLOW_ALL }) },
    );

    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByText(/已自动脱敏 3 行/)).toBeTruthy();
    expect(within(drawer).getByText(/已安全截断/)).toBeTruthy();
    expect(within(drawer).getByText("upstream port out of range")).toBeTruthy();
    expect(within(drawer).getByText("高危变更")).toBeTruthy();
    const btn = within(drawer).getByRole("button", { name: /确认并应用变更/ });
    expect(btn.getAttribute("aria-disabled")).toBe("true");
  });

  it("并发乐观锁冲突 AIR-CONFLICT：展示冲突提示并支持一键重新预演刷新", async () => {
    let previewCount = 0;
    const commitCurrent = vi
      .fn()
      .mockRejectedValueOnce(new ControlError(409, "conflict", "AIR-CONFLICT", "req-1", null))
      .mockResolvedValueOnce(undefined);

    const adapter: ConfigVersionAdapter = {
      domain: "gateway",
      targetLabel: "gateway",
      scopeKey: "local:gateway:conflict",
      historyOp: "gateway.history",
      previewOp: "gateway.preview",
      writeOp: "gateway.apply",
      fetchHistory: async () => ({ domain: "gateway", target: "gateway", versions: [], total: 0, has_more: false }),
      fetchVersion: async (r) => makeVersion(r, ""),
      fetchPreview: async () => {
        previewCount += 1;
        return makePlan({ expected_revision: previewCount });
      },
      commitCurrent,
    };

    renderWithProviders(
      <ConfigVersionDrawer open onOpenChange={() => {}} initialTab="preview" adapter={adapter} />,
      { accessSource: createTestFactSource({ ops: ALLOW_ALL }) },
    );

    const drawer = await screen.findByRole("dialog");
    await within(drawer).findByText("基准版本 v1");
    await userEvent.click(within(drawer).getByRole("button", { name: "确认并应用变更" }));
    expect(await within(drawer).findByText("检测到并发版本冲突")).toBeTruthy();

    await userEvent.click(within(drawer).getByRole("button", { name: "重新预演并刷新" }));
    await within(drawer).findByText("基准版本 v2");
    expect(within(drawer).queryByText("检测到并发版本冲突")).toBeNull();
  });

  it("版本历史分页、键盘 J/K 巡检与过期异步快照竞态丢弃", async () => {
    const page1: ConfigHistoryResult = {
      domain: "gateway",
      target: "gateway",
      versions: [makeVersion(3, "v3 text"), makeVersion(2, "v2 text")].map(({ text, ...info }) => (void text, info)),
      total: 3,
      has_more: true,
      next_before: 2,
    };
    const page2: ConfigHistoryResult = {
      domain: "gateway",
      target: "gateway",
      versions: [makeVersion(1, "v1 text")].map(({ text, ...info }) => (void text, info)),
      total: 3,
      has_more: false,
    };

    let resolveV3!: (v: ConfigVersionResult) => void;
    const v3Promise = new Promise<ConfigVersionResult>((resolve) => {
      resolveV3 = resolve;
    });

    const adapter: ConfigVersionAdapter = {
      domain: "gateway",
      targetLabel: "gateway",
      scopeKey: "local:gateway:race",
      historyOp: "gateway.history",
      previewOp: "gateway.preview",
      writeOp: "gateway.apply",
      rollbackOp: "gateway.rollback",
      fetchHistory: async (p) => (p.before_revision === 2 ? page2 : page1),
      fetchVersion: async (rev) => {
        if (rev === 3) return v3Promise;
        return makeVersion(rev, "SNAPSHOT_FOR_V" + rev);
      },
      fetchPreview: async () => makePlan(),
      commitCurrent: vi.fn(),
      commitRollback: vi.fn(),
    };

    renderWithProviders(
      <ConfigVersionDrawer open onOpenChange={() => {}} initialTab="history" adapter={adapter} />,
      { accessSource: createTestFactSource({ ops: ALLOW_ALL }) },
    );

    const drawer = await screen.findByRole("dialog");
    await within(drawer).findByText("共 3 个版本");

    // 趁 v3 还在挂起，立刻按 J 切到 v2
    fireEvent.keyDown(window, { key: "j" });
    expect(await within(drawer).findByText("SNAPSHOT_FOR_V2")).toBeTruthy();

    // 迟到的 v3 响应返回，应被代次号丢弃，不得覆盖 v2
    resolveV3(makeVersion(3, "STALE_V3_SHOULD_NOT_SHOW"));
    await waitFor(() => expect(within(drawer).getByText("SNAPSHOT_FOR_V2")).toBeTruthy());
    expect(within(drawer).queryByText("STALE_V3_SHOULD_NOT_SHOW")).toBeNull();

    // 点击加载更多，加载 v1
    await userEvent.click(within(drawer).getByRole("button", { name: "加载更早版本" }));
    expect(await within(drawer).findByText("v1")).toBeTruthy();
  });

  it("systemd unit 历史对比不伪造回滚提交按钮，展示只读对比说明", async () => {
    const adapter: ConfigVersionAdapter = {
      domain: "systemd_unit",
      targetLabel: "api",
      path: "api.service",
      scopeKey: "local:unit:api",
      historyOp: "service.unit.history",
      previewOp: "service.unit.preview",
      writeOp: "service.unit.apply",
      fetchHistory: async () => ({
        domain: "systemd_unit",
        target: "api",
        versions: [makeVersion(1, "[Service]\nUser=api", { domain: "systemd_unit", target: "api" })].map(
          ({ text, ...info }) => (void text, info),
        ),
        total: 1,
        has_more: false,
      }),
      fetchVersion: async (rev) => makeVersion(rev, "[Service]\nUser=api", { domain: "systemd_unit", target: "api" }),
      fetchPreview: async () => makePlan({ domain: "systemd_unit", target: "api" }),
      commitCurrent: vi.fn(),
    };

    renderWithProviders(
      <ConfigVersionDrawer open onOpenChange={() => {}} initialTab="history" adapter={adapter} />,
      { accessSource: createTestFactSource({ ops: ALLOW_ALL }) },
    );

    const drawer = await screen.findByRole("dialog");
    await userEvent.click(await within(drawer).findByRole("button", { name: "预演差异对比" }));
    expect(await within(drawer).findByText(/systemd unit 应用操作会下发服务当前的期望声明/)).toBeTruthy();
    expect(within(drawer).queryByRole("button", { name: /确认并回滚/ })).toBeNull();
  });
  it("重新预演入口唯一：预演视图只保留顶部信息条右侧的一处「重新预演」", async () => {
    const adapter: ConfigVersionAdapter = {
      domain: "gateway",
      targetLabel: "gateway",
      scopeKey: "local:gateway:single-refresh",
      historyOp: "gateway.history",
      previewOp: "gateway.preview",
      writeOp: "gateway.apply",
      fetchHistory: async () => ({ domain: "gateway", target: "gateway", versions: [], total: 0, has_more: false }),
      fetchVersion: async (r) => makeVersion(r, ""),
      fetchPreview: async () => makePlan(),
      commitCurrent: vi.fn(),
    };
    renderWithProviders(
      <ConfigVersionDrawer open onOpenChange={() => {}} initialTab="preview" adapter={adapter} />,
      { accessSource: createTestFactSource({ ops: ALLOW_ALL }) },
    );
    const drawer = await screen.findByRole("dialog");
    await within(drawer).findByText("基准版本 v2");
    expect(within(drawer).getAllByRole("button", { name: "重新预演" })).toHaveLength(1);
  });
});
