import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../../access/testing";
import type { ConfigHistoryResult, ConfigVersionResult } from "../../../contract/contract";
import { ConfigVersionTimeline } from "./ConfigVersionTimeline";
import type { ConfigHistorySource } from "./types";

const ALLOW_ALL = {
  "gateway.history": verdict(true),
  "gateway.show": verdict(true),
  "gateway.rollback": verdict(true, "write", "none"),
  "service.unit.history": verdict(true),
  "service.unit.show": verdict(true),
};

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

function info(v: ConfigVersionResult) {
  const { text, ...rest } = v;
  void text;
  return rest;
}

describe("ConfigVersionTimeline", () => {
  it("版本历史分页、键盘 J/K 巡检与过期异步快照竞态丢弃", async () => {
    const page1: ConfigHistoryResult = {
      domain: "gateway",
      target: "gateway",
      versions: [makeVersion(3, "v3 text"), makeVersion(2, "v2 text")].map(info),
      total: 3,
      has_more: true,
      next_before: 2,
    };
    const page2: ConfigHistoryResult = {
      domain: "gateway",
      target: "gateway",
      versions: [makeVersion(1, "v1 text")].map(info),
      total: 3,
      has_more: false,
    };
    let resolveV3!: (v: ConfigVersionResult) => void;
    const v3Promise = new Promise<ConfigVersionResult>((resolve) => {
      resolveV3 = resolve;
    });
    const source: ConfigHistorySource = {
      domain: "gateway",
      targetLabel: "gateway",
      scopeKey: "local:gateway:race",
      historyOp: "gateway.history",
      rollbackOp: "gateway.rollback",
      fetchHistory: async (p) => (p.before_revision === 2 ? page2 : page1),
      fetchVersion: async (rev) => (rev === 3 ? v3Promise : makeVersion(rev, "SNAPSHOT_FOR_V" + rev)),
      onRequestRollback: vi.fn(),
    };
    renderWithProviders(<ConfigVersionTimeline source={source} />, {
      accessSource: createTestFactSource({ ops: ALLOW_ALL }),
    });
    const region = await screen.findByRole("region", { name: "变更历史" });
    await within(region).findByText("共 3 个版本");
    fireEvent.keyDown(window, { key: "j" });
    expect(await within(region).findByText("SNAPSHOT_FOR_V2")).toBeTruthy();
    resolveV3(makeVersion(3, "STALE_V3_SHOULD_NOT_SHOW"));
    await waitFor(() => expect(within(region).getByText("SNAPSHOT_FOR_V2")).toBeTruthy());
    expect(within(region).queryByText("STALE_V3_SHOULD_NOT_SHOW")).toBeNull();
    await userEvent.click(within(region).getByRole("button", { name: "加载更早版本" }));
    expect(await within(region).findByText("v1")).toBeTruthy();
  });

  it("只读审计不提供回滚回调时不出现回滚按钮", async () => {
    const source: ConfigHistorySource = {
      domain: "systemd_unit",
      targetLabel: "api",
      path: "api.service",
      scopeKey: "local:unit:api",
      historyOp: "service.unit.history",
      fetchHistory: async () => ({
        domain: "systemd_unit",
        target: "api",
        versions: [makeVersion(1, "[Service]\nUser=api", { domain: "systemd_unit", target: "api" })].map(info),
        total: 1,
        has_more: false,
      }),
      fetchVersion: async (rev) => makeVersion(rev, "[Service]\nUser=api", { domain: "systemd_unit", target: "api" }),
    };
    renderWithProviders(<ConfigVersionTimeline source={source} />, {
      accessSource: createTestFactSource({ ops: ALLOW_ALL }),
    });
    const region = await screen.findByRole("region", { name: "变更历史" });
    expect((await within(region).findAllByText("v1")).length).toBeGreaterThan(0);
    expect(within(region).queryByRole("button", { name: "回滚至此版本" })).toBeNull();
  });

  it("回滚至此版本只把版本号交给调用方，不在时间线内提交", async () => {
    const onRequestRollback = vi.fn();
    const source: ConfigHistorySource = {
      domain: "gateway",
      targetLabel: "gateway",
      scopeKey: "local:gateway:rollback",
      historyOp: "gateway.history",
      rollbackOp: "gateway.rollback",
      fetchHistory: async () => ({
        domain: "gateway",
        target: "gateway",
        versions: [makeVersion(2, "gateway text")].map(info),
        total: 1,
        has_more: false,
      }),
      fetchVersion: async (rev) => makeVersion(rev, "gateway text"),
      onRequestRollback,
    };
    renderWithProviders(<ConfigVersionTimeline source={source} />, {
      accessSource: createTestFactSource({ ops: ALLOW_ALL }),
    });
    await userEvent.click(await screen.findByRole("button", { name: "回滚至此版本" }));
    expect(onRequestRollback).toHaveBeenCalledWith(2);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("输入框聚焦时 J/K 不切换版本", async () => {
    const source: ConfigHistorySource = {
      domain: "gateway",
      targetLabel: "gateway",
      scopeKey: "local:gateway:editable",
      historyOp: "gateway.history",
      fetchHistory: async () => ({
        domain: "gateway",
        target: "gateway",
        versions: [makeVersion(2, "SNAP_V2"), makeVersion(1, "SNAP_V1")].map(info),
        total: 2,
        has_more: false,
      }),
      fetchVersion: async (rev) => makeVersion(rev, "SNAP_V" + rev),
    };
    renderWithProviders(
      <>
        <input aria-label="备注" />
        <ConfigVersionTimeline source={source} />
      </>,
      { accessSource: createTestFactSource({ ops: ALLOW_ALL }) },
    );
    expect(await screen.findByText("SNAP_V2")).toBeTruthy();
    const input = screen.getByLabelText("备注");
    input.focus();
    fireEvent.keyDown(input, { key: "j" });
    await waitFor(() => expect(screen.getByText("SNAP_V2")).toBeTruthy());
    expect(screen.queryByText("SNAP_V1")).toBeNull();
  });

  it("模态浮层打开时 J/K 不驱动时间线切换版本", async () => {
    const source: ConfigHistorySource = {
      domain: "gateway",
      targetLabel: "gateway",
      scopeKey: "local:gateway:modal",
      historyOp: "gateway.history",
      fetchHistory: async () => ({
        domain: "gateway",
        target: "gateway",
        versions: [makeVersion(2, "SNAP_V2"), makeVersion(1, "SNAP_V1")].map(info),
        total: 2,
        has_more: false,
      }),
      fetchVersion: async (rev) => makeVersion(rev, "SNAP_V" + rev),
    };
    renderWithProviders(<ConfigVersionTimeline source={source} />, {
      accessSource: createTestFactSource({ ops: ALLOW_ALL }),
    });
    expect(await screen.findByText("SNAP_V2")).toBeTruthy();
    const modal = document.createElement("div");
    modal.setAttribute("role", "dialog");
    document.body.appendChild(modal);
    try {
      fireEvent.keyDown(window, { key: "j" });
      fireEvent.keyDown(window, { key: "ArrowDown" });
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(screen.getByText("SNAP_V2")).toBeTruthy();
      expect(screen.queryByText("SNAP_V1")).toBeNull();
    } finally {
      modal.remove();
    }
    fireEvent.keyDown(window, { key: "j" });
    expect(await screen.findByText("SNAP_V1")).toBeTruthy();
  });
});
