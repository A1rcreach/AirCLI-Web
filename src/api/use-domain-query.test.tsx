import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createNodeScopeStore, NodeScopeProvider } from "../node-scope";
import { lazyHostSource } from "../app/lazy-source";
import { queryKeys } from "./keys";
import { useDomainQuery, useHostQuery, usePagedDomainQuery } from "./use-domain-query";

function makeWrapper(initialNodeId: string | null = null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 60_000 } },
  });
  const nodeScope = createNodeScopeStore();
  if (initialNodeId !== null) nodeScope.set({ nodeId: initialNodeId, label: initialNodeId });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <NodeScopeProvider store={nodeScope}>{children}</NodeScopeProvider>
    </QueryClientProvider>
  );
  return { queryClient, nodeScope, wrapper };
}

describe("useHostQuery 切节点隔离与竞态防护 (W1-2)", () => {
  it("切节点竞态：Node A 请求 in-flight 时切到 Node B，延迟返回的 Node A 响应只写入 Node A 缓存且 transport 携带发起时锁定的 nodeId", async () => {
    const { queryClient, nodeScope, wrapper } = makeWrapper("node-a");

    const deferred = new Map<string, { resolve: (v: string[]) => void }>();
    const transportCalls: { op: string; nodeId: string | undefined }[] = [];

    const source = lazyHostSource<{ list: (signal?: AbortSignal) => Promise<string[]> }>(
      () => nodeScope.get().nodeId,
      async () => (pinnedNodeId) => ({
        list: () => {
          const target = pinnedNodeId ?? undefined;
          transportCalls.push({ op: "service.list", nodeId: target });
          return new Promise<string[]>((resolve) => {
            deferred.set(pinnedNodeId ?? "local", { resolve });
          });
        },
      }),
    );

    // 保留一个独立订阅者防止切节点时 TanStack Query 自动 cancel Node A，以真实复现延迟响应回写场景
    const nodeAObserver = new QueryObserver<string[]>(queryClient, {
      queryKey: queryKeys.host.services.list("node-a"),
      queryFn: ({ signal }) => source.list(signal),
    });
    const unsubA = nodeAObserver.subscribe(() => {});

    const { result } = renderHook(
      () => useHostQuery((n) => queryKeys.host.services.list(n), (signal) => source.list(signal)),
      { wrapper },
    );

    await waitFor(() => expect(deferred.has("node-a")).toBe(true));

    // Node A 仍在 in-flight，立刻切换到 Node B
    act(() => {
      nodeScope.set({ nodeId: "node-b", label: "Node B" });
    });

    await waitFor(() => expect(deferred.has("node-b")).toBe(true));

    // Node A 延迟返回
    act(() => {
      deferred.get("node-a")?.resolve(["svc-on-a"]);
    });

    await waitFor(() => {
      expect(queryClient.getQueryData(queryKeys.host.services.list("node-a"))).toEqual(["svc-on-a"]);
    });
    unsubA();
    // Node B 缓存与当前渲染绝不被 Node A 污染
    expect(queryClient.getQueryData(queryKeys.host.services.list("node-b"))).toBeUndefined();
    expect(result.current.data).toBeUndefined();

    // Node B 返回
    act(() => {
      deferred.get("node-b")?.resolve(["svc-on-b"]);
    });

    await waitFor(() => expect(result.current.data).toEqual(["svc-on-b"]));
    expect(transportCalls).toEqual([
      { op: "service.list", nodeId: "node-a" },
      { op: "service.list", nodeId: "node-b" },
    ]);
  });

  it("跨节点绝不复用旧节点 placeholderData；同节点内切换筛选参数仍平滑保留上一份数据", async () => {
    const { nodeScope, wrapper } = makeWrapper("node-a");

    let resolveNodeB!: (v: string[]) => void;
    let resolveSameNodeFilter!: (v: string[]) => void;

    const { result, rerender } = renderHook(
      ({ openOnly }: { openOnly: boolean }) =>
        useHostQuery<string[]>(
          (n) => queryKeys.host.monitoring.findings(n, openOnly),
          () => {
            const cur = nodeScope.get().nodeId;
            if (cur === "node-a" && openOnly) return Promise.resolve(["finding-a-open"]);
            if (cur === "node-a" && !openOnly) {
              return new Promise<string[]>((resolve) => {
                resolveSameNodeFilter = resolve;
              });
            }
            return new Promise<string[]>((resolve) => {
              resolveNodeB = resolve;
            });
          },
        ),
      { wrapper, initialProps: { openOnly: true } },
    );

    // 1. Node A 初次加载完成
    await waitFor(() => expect(result.current.data).toEqual(["finding-a-open"]));

    // 2. 同节点内切换筛选条件（openOnly: true -> false）：平滑保留上一份数据
    rerender({ openOnly: false });
    expect(result.current.data).toEqual(["finding-a-open"]);
    expect(result.current.isPlaceholderData).toBe(true);

    act(() => {
      resolveSameNodeFilter(["finding-a-all"]);
    });
    await waitFor(() => {
      expect(result.current.data).toEqual(["finding-a-all"]);
      expect(result.current.isPlaceholderData).toBe(false);
    });

    // 3. 跨节点切换到 Node B：绝不展示 Node A 的数据作为 placeholderData
    act(() => {
      nodeScope.set({ nodeId: "node-b", label: "Node B" });
    });

    expect(result.current.data).toBeUndefined();
    expect(result.current.isPlaceholderData).toBe(false);
    expect(result.current.isPending).toBe(true);

    act(() => {
      resolveNodeB(["finding-b-all"]);
    });
    await waitFor(() => expect(result.current.data).toEqual(["finding-b-all"]));
  });

  it("自定义 placeholderData 回调在跨节点切换时收到的 prev 也必须为 undefined", async () => {
    const { nodeScope, wrapper } = makeWrapper("node-a");
    const seenPrev: (string | undefined)[] = [];

    const { result } = renderHook(
      () =>
        useHostQuery<string>(
          (n) => queryKeys.host.users.detail(n, "alice"),
          () => {
            const cur = nodeScope.get().nodeId;
            if (cur === "node-a") return Promise.resolve("alice@node-a");
            return new Promise<string>(() => {
              // 保持 Node B pending
            });
          },
          {
            placeholderData: (prev) => {
              seenPrev.push(prev);
              return prev;
            },
          },
        ),
      { wrapper },
    );

    await waitFor(() => expect(result.current.data).toBe("alice@node-a"));

    act(() => {
      nodeScope.set({ nodeId: "node-b", label: "Node B" });
    });

    expect(result.current.data).toBeUndefined();
    expect(seenPrev[seenPrev.length - 1]).toBeUndefined();
  });
});

describe("useDomainQuery 与 usePagedDomainQuery 引用稳定与非原地变异 (W2-4)", () => {
  it("同节点重渲染时 reload 引用严格稳定，且返回新对象不原地变异", async () => {
    const { wrapper } = makeWrapper(null);
    const fetcher = vi.fn(async () => ({ count: 1 }));

    const { result, rerender } = renderHook(
      ({ tick }: { tick: number }) => {
        void tick;
        return useDomainQuery(queryKeys.hub.nodes.list, () => fetcher());
      },
      { wrapper, initialProps: { tick: 0 } },
    );

    await waitFor(() => expect(result.current.data).toEqual({ count: 1 }));
    const firstResult = result.current;
    const firstReload = result.current.reload;

    rerender({ tick: 1 });
    expect(result.current.reload).toBe(firstReload);
    expect(result.current).not.toBe(firstResult);
    expect(Object.prototype.hasOwnProperty.call(result.current, "reload")).toBe(true);
  });

  it("usePagedDomainQuery 重渲染时 reload 与 loadMore 引用稳定", async () => {
    const { wrapper } = makeWrapper(null);
    const fetchPage = vi.fn(async () => ({ items: ["a"], next: "c2" as string | null }));

    const { result, rerender } = renderHook(
      ({ tick }: { tick: number }) => {
        void tick;
        return usePagedDomainQuery(queryKeys.hub.nodes.list, () => fetchPage());
      },
      { wrapper, initialProps: { tick: 0 } },
    );

    await waitFor(() => expect(result.current.data).toEqual(["a"]));
    const firstReload = result.current.reload;
    const firstLoadMore = result.current.loadMore;

    rerender({ tick: 1 });
    expect(result.current.reload).toBe(firstReload);
    expect(result.current.loadMore).toBe(firstLoadMore);
  });
});
