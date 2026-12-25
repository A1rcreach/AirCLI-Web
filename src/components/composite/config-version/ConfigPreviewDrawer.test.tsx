import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../../access/testing";
import { ControlError } from "../../../control";
import type { ConfigDiffPlan } from "../../../contract/contract";
import { ConfigPreviewDrawer } from "./ConfigPreviewDrawer";
import type { ConfigPreviewAdapter, ConfigPreviewRequest } from "./types";

const ALLOW_ALL = {
  "gateway.preview": verdict(true),
  "gateway.apply": verdict(true, "write", "none"),
  "gateway.rollback": verdict(true, "write", "none"),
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

function adapter(overrides: Partial<ConfigPreviewAdapter> = {}): ConfigPreviewAdapter {
  return {
    domain: "gateway",
    targetLabel: "gateway",
    scopeKey: "local:gateway",
    previewOp: "gateway.preview",
    writeOp: "gateway.apply",
    fetchPreview: async () => makePlan(),
    commit: vi.fn(),
    ...overrides,
  };
}

function renderDrawer(a: ConfigPreviewAdapter, request: ConfigPreviewRequest = { kind: "current" }) {
  return renderWithProviders(
    <ConfigPreviewDrawer open onClose={() => {}} adapter={a} request={request} />,
    { accessSource: createTestFactSource({ ops: ALLOW_ALL }) },
  );
}

describe("ConfigPreviewDrawer", () => {
  it("零基线首次预演与提交：展示首次基线并原样透传 expected_revision=0 与 expected_sha256=''", async () => {
    const commit = vi.fn().mockResolvedValue(undefined);
    renderDrawer(
      adapter({
        scopeKey: "local:gateway:zero",
        fetchPreview: async () => makePlan({ expected_revision: 0, expected_sha256: "", risk_level: "medium" }),
        commit,
      }),
    );
    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByText("首次基线（尚无历史版本）")).toBeTruthy();
    expect(within(drawer).queryByRole("tab", { name: "版本历史" })).toBeNull();
    expect(within(drawer).queryByText("变更历史")).toBeNull();
    await userEvent.type(within(drawer).getByLabelText("变更备注（可选）"), "首次上线");
    await userEvent.click(within(drawer).getByRole("button", { name: "确认并应用变更" }));
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(commit.mock.calls[0]?.[0]).toEqual({ kind: "current" });
    expect(commit.mock.calls[0]?.[1]).toMatchObject({ expected_revision: 0, expected_sha256: "" });
    expect(commit.mock.calls[0]?.[2]).toBe("首次上线");
  });

  it("脱敏、截断与阻断性校验提示：存在 error issue 时禁止提交", async () => {
    renderDrawer(
      adapter({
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
      }),
    );
    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByText(/已自动脱敏 3 行/)).toBeTruthy();
    expect(within(drawer).getByText(/已安全截断/)).toBeTruthy();
    expect(within(drawer).getByText("upstream port out of range")).toBeTruthy();
    expect(within(drawer).getByText("高危变更")).toBeTruthy();
    expect(within(drawer).getByRole("button", { name: /确认并应用变更/ }).getAttribute("aria-disabled")).toBe("true");
  });

  it("并发乐观锁冲突 AIR-CONFLICT：展示冲突提示并支持一键重新预演刷新", async () => {
    let previewCount = 0;
    const commit = vi
      .fn()
      .mockRejectedValueOnce(new ControlError(409, "conflict", "AIR-CONFLICT", "req-1", null))
      .mockResolvedValueOnce(undefined);
    renderDrawer(
      adapter({
        fetchPreview: async () => {
          previewCount += 1;
          return makePlan({ expected_revision: previewCount });
        },
        commit,
      }),
    );
    const drawer = await screen.findByRole("dialog");
    await within(drawer).findByText("基准版本 v1");
    await userEvent.click(within(drawer).getByRole("button", { name: "确认并应用变更" }));
    expect((await within(drawer).findAllByText("检测到并发版本冲突")).length).toBeGreaterThan(0);
    await userEvent.click(within(drawer).getByRole("button", { name: "重新预演并刷新" }));
    await within(drawer).findByText("基准版本 v2");
    expect(within(drawer).queryByText("检测到并发版本冲突")).toBeNull();
  });

  it("重新预演入口唯一，且回滚请求提交时带上目标版本", async () => {
    const commit = vi.fn().mockResolvedValue(undefined);
    renderDrawer(adapter({ rollbackOp: "gateway.rollback", commit }), { kind: "rollback", revision: 1 });
    const drawer = await screen.findByRole("dialog");
    await within(drawer).findByText("预演回滚至历史版本 v1");
    expect(within(drawer).getAllByRole("button", { name: "重新预演" })).toHaveLength(1);
    await userEvent.click(within(drawer).getByRole("button", { name: "确认并回滚至 v1" }));
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
    expect(commit.mock.calls[0]?.[0]).toEqual({ kind: "rollback", revision: 1 });
  });

  it("迟到的预演响应不得覆盖更新的请求", async () => {
    let resolveFirst!: (plan: ConfigDiffPlan) => void;
    const first = new Promise<ConfigDiffPlan>((resolve) => {
      resolveFirst = resolve;
    });
    let calls = 0;
    const a = adapter({
      fetchPreview: async () => {
        calls += 1;
        if (calls === 1) return first;
        return makePlan({ expected_revision: 9 });
      },
    });
    const switchRequest: { current: ((req: ConfigPreviewRequest) => void) | null } = { current: null };
    function Harness() {
      const [request, setRequest] = useState<ConfigPreviewRequest>({ kind: "current" });
      switchRequest.current = setRequest;
      return <ConfigPreviewDrawer open onClose={() => {}} adapter={{ ...a, rollbackOp: "gateway.rollback" }} request={request} />;
    }
    renderWithProviders(<Harness />, { accessSource: createTestFactSource({ ops: ALLOW_ALL }) });
    await screen.findByRole("dialog");
    switchRequest.current?.({ kind: "rollback", revision: 1 });
    await screen.findByText("基准版本 v9");
    resolveFirst(makePlan({ expected_revision: 3 }));
    await waitFor(() => expect(screen.getByText("基准版本 v9")).toBeTruthy());
    expect(screen.queryByText("基准版本 v3")).toBeNull();
  });
});
