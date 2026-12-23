import { describe, expect, it, vi } from "vitest";
import type { ServicesSource, TerminalSession } from "../modules/services/source";
import { lazyAsyncSource, lazyHostSource, lazyServicesSource } from "./lazy-source";

interface Demo {
  list(x: number): Promise<string>;
}

describe("域数据源惰性代理", () => {
  it("首次调用前不加载，多次调用只加载一次并转发参数与结果", async () => {
    const impl: Demo = { list: vi.fn(async (x: number) => "v" + x) };
    const load = vi.fn(async () => impl);
    const src = lazyAsyncSource(load);
    expect(load).not.toHaveBeenCalled();
    await expect(src.list(1)).resolves.toBe("v1");
    await expect(src.list(2)).resolves.toBe("v2");
    expect(load).toHaveBeenCalledTimes(1);
    expect(impl.list).toHaveBeenCalledTimes(2);
  });

  it("不会被当成 thenable", async () => {
    const load = vi.fn(async (): Promise<Demo> => ({ list: async () => "x" }));
    const src = lazyAsyncSource(load);
    expect((src as unknown as { then?: unknown }).then).toBeUndefined();
    await Promise.resolve();
    expect(load).not.toHaveBeenCalled();
  });

  it("lazyHostSource 在调用瞬间同步锁定 nodeId，即使动态 import 期间切换节点也不飘移", async () => {
    let currentNode: string | null = "node-a";
    let resolveLoad!: (factory: (nodeId: string | null) => Demo) => void;
    const loadFactory = vi.fn(
      () =>
        new Promise<(nodeId: string | null) => Demo>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const observed: { nodeId: string | null; x: number }[] = [];
    const src = lazyHostSource(() => currentNode, loadFactory);

    // Node A 发起调用时动态 import 尚未完成
    const pA = src.list(1);
    // 在 import resolve 前切到 Node B 并发起第二次调用
    currentNode = "node-b";
    const pB = src.list(2);

    resolveLoad((pinnedNodeId) => ({
      list: async (x: number) => {
        observed.push({ nodeId: pinnedNodeId, x });
        return `${pinnedNodeId ?? "local"}:${x}`;
      },
    }));

    await expect(pA).resolves.toBe("node-a:1");
    await expect(pB).resolves.toBe("node-b:2");
    expect(loadFactory).toHaveBeenCalledTimes(1);
    expect(observed).toEqual([
      { nodeId: "node-a", x: 1 },
      { nodeId: "node-b", x: 2 },
    ]);
  });

  it("服务域 terminal 同步锁定发起时刻的 nodeId，加载完成后按序接上缓存输入，close 后不再打开", async () => {
    let currentNode: string | null = "node-a";
    const real: TerminalSession = { write: vi.fn(), resize: vi.fn(), close: vi.fn() };
    const openedNodes: (string | null)[] = [];
    const terminal = vi.fn((pinnedNode: string | null) => {
      openedNodes.push(pinnedNode);
      return real;
    });
    const list = vi.fn(async () => []);
    let resolveLoad!: (factory: (nodeId: string | null) => ServicesSource) => void;
    const load = vi.fn(
      () =>
        new Promise<(nodeId: string | null) => ServicesSource>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const src = lazyServicesSource(() => currentNode, load);
    const events = { onStart: vi.fn(), onOutput: vi.fn(), onEnd: vi.fn() };

    const s = src.terminal({ name: "a" } as Parameters<ServicesSource["terminal"]>[0], events);
    s.write("ls\n");
    s.resize(10, 20);
    // 在模块加载完成前切换全局节点到 node-b
    currentNode = "node-b";
    resolveLoad((pinnedNode) => ({ terminal: () => terminal(pinnedNode), list }) as unknown as ServicesSource);

    await vi.waitFor(() => expect(real.write).toHaveBeenCalledWith("ls\n"));
    expect(real.resize).toHaveBeenCalledWith(10, 20);
    expect(openedNodes).toEqual(["node-a"]);
    await src.list();
    expect(load).toHaveBeenCalledTimes(1);

    const s2 = src.terminal({ name: "b" } as Parameters<ServicesSource["terminal"]>[0], events);
    s2.close();
    await Promise.resolve();
    await Promise.resolve();
    expect(terminal).toHaveBeenCalledTimes(1);
  });
});
