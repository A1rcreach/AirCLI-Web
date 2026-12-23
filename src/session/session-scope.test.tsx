import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../testing/render-with-providers";
import { createNodeScopeStore } from "../node-scope";
import { createTelemetryStream } from "../control";
import { STORAGE_KEYS } from "../primitive/storage/keys";
import { createTestSessionSource } from "./testing";

const snapshot = (nodeId: string) => ({ node_id: nodeId, ts: 1_766_000_000, online: true });

beforeEach(() => {
  sessionStorage.clear();
});

describe("登出 / 401 清空按账号隔离的状态", () => {
  it("选定 Spoke 后会话失效（401）：节点作用域、查询缓存、遥测快照与权限快照全部清空", async () => {
    const session = createTestSessionSource();
    const nodeScope = createNodeScopeStore(sessionStorage);
    const telemetry = createTelemetryStream({ factory: () => ({ readyState: 1, onopen: null, onmessage: null, onerror: null, close: () => {} }) });
    // 进入 Spoke 页面，由路由同步把节点作用域设为 n1
    telemetry.seed([snapshot("n1")]);
    const view = await renderRoute("/hosts/n1/", { sessionSource: session, nodeScope, telemetryStream: telemetry });
    await waitFor(() => expect(view.access.getState().snapshot).not.toBeNull());
    view.queryClient.setQueryData(["session-scope-probe"], { secret: "old-account" });
    expect(sessionStorage.getItem(STORAGE_KEYS.nodeScope)).toContain("n1");
    expect(telemetry.latestAll()).toHaveLength(1);

    act(() => session.signOut());

    await waitFor(() => expect(sessionStorage.getItem(STORAGE_KEYS.nodeScope)).toBeNull());
    expect(nodeScope.get().nodeId).toBeNull();
    expect(view.queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(telemetry.latestAll()).toHaveLength(0);
    expect(telemetry.series("n1")).toHaveLength(0);
    expect(view.access.getState().snapshot).toBeNull();
  });

  it("退出登录：整页回登录页之前清掉 sessionStorage 里的 Spoke 选择与其余按账号隔离的状态", async () => {
    const replace = vi.fn();
    vi.stubGlobal("location", { ...window.location, replace });
    try {
      const session = createTestSessionSource();
      const nodeScope = createNodeScopeStore(sessionStorage);
      const telemetry = createTelemetryStream({ factory: () => ({ readyState: 1, onopen: null, onmessage: null, onerror: null, close: () => {} }) });
      // 进入 Spoke 页面，由路由同步把节点作用域设为 n1
      telemetry.seed([snapshot("n1")]);
      const view = await renderRoute("/hosts/n1/", { sessionSource: session, nodeScope, telemetryStream: telemetry });
      await waitFor(() => expect(view.access.getState().snapshot).not.toBeNull());
      view.queryClient.setQueryData(["session-scope-probe"], 1);

      await userEvent.click(await screen.findByRole("button", { name: "账号" }));
      await userEvent.click(await screen.findByRole("menuitem", { name: "退出登录" }));

      await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
      expect(sessionStorage.getItem(STORAGE_KEYS.nodeScope)).toBeNull();
      expect(view.queryClient.getQueryCache().getAll()).toHaveLength(0);
      expect(telemetry.latestAll()).toHaveLength(0);
      expect(view.access.getState().snapshot).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
