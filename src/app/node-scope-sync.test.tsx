import { describe, expect, it } from "vitest";
import { waitFor } from "@testing-library/react";
import { renderRoute } from "../testing/render-with-providers";
import { createNodeScopeStore } from "../node-scope";
import { createTestSystemSource } from "../modules/system/testing";

/** 记录每次系统域数据源方法发起同步时刻 store 里的节点作用域（与 lazyHostSource 锁定 nodeId 的时刻一致） */
function recordingSystem(nodeScope: ReturnType<typeof createNodeScopeStore>) {
  const base = createTestSystemSource();
  const seen: (string | null)[] = [];
  const systemSource = new Proxy(base, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        seen.push(nodeScope.get().nodeId);
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
  return { systemSource, seen };
}

describe("NodeScope 与 URL 同步时机", () => {
  it("sessionStorage 残留 Spoke 时刷新进入 /hosts/local 子页：首轮宿主机域请求已是本机作用域", async () => {
    const nodeScope = createNodeScopeStore(undefined);
    nodeScope.set({ nodeId: "n-spoke", label: "spoke" });
    const { systemSource, seen } = recordingSystem(nodeScope);
    await renderRoute("/hosts/local/system", { nodeScope, systemSource });
    await waitFor(() => expect(seen.length).toBeGreaterThan(0));
    expect(seen[0]).toBeNull();
    expect(seen.every((n) => n === null)).toBe(true);
    expect(nodeScope.get().nodeId).toBeNull();
  });

  it("sessionStorage 残留其它 Spoke 时刷新进入 /hosts/n1 子页：不沿用残留的其它 Spoke，Hub 状态就绪后定向到 n1", async () => {
    const nodeScope = createNodeScopeStore(undefined);
    nodeScope.set({ nodeId: "n-spoke", label: "spoke" });
    const { systemSource, seen } = recordingSystem(nodeScope);
    await renderRoute("/hosts/n1/system", { nodeScope, systemSource, accessSource: createTestFactSource({ ops: { "node.list": verdict(true), "system.config.show": verdict(true), "system.status": verdict(true), "node.hub.status": verdict(true) } }) });
    await waitFor(() => expect(seen.length).toBeGreaterThan(0));
        // Hub 状态尚未返回前无法区分 hostId 是否为本机 Hub 的 node_id，沿用既有策略先回本机；但绝不能沿用残留的其它 Spoke
    expect(seen).not.toContain("n-spoke");
    await waitFor(() => expect(nodeScope.get().nodeId).toBe("n1"));
    await waitFor(() => expect(seen).toContain("n1"));
    expect(seen).not.toContain("n-spoke");
  });

  it("残留 Spoke 时刷新进入全局页：即为 Hub 视角", async () => {
    const nodeScope = createNodeScopeStore(undefined);
    nodeScope.set({ nodeId: "n-spoke", label: "spoke" });
    await renderRoute("/overview", { nodeScope });
    expect(nodeScope.get().nodeId).toBeNull();
  });
});

import { createTestFactSource, verdict } from "../access/testing";