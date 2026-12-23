import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { createNodeScopeStore, NodeScopeProvider } from "../../node-scope";
import type { LogChunk, Sample, ServicesSource } from "./source";
import { useLogStream, useStatsStream } from "./use-streams";

function makeNodeWrapper(initialNodeId: string | null) {
  const nodeScope = createNodeScopeStore();
  if (initialNodeId !== null) nodeScope.set({ nodeId: initialNodeId, label: initialNodeId });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NodeScopeProvider store={nodeScope}>{children}</NodeScopeProvider>
  );
  return { nodeScope, wrapper };
}

const sampleOf = (cpuRate: number): Sample => ({
  at: 1_700_000_000,
  cpuNs: -1,
  cpuRate,
  memBytes: 1024,
  memLimit: 4096,
  pids: 1,
  ioRead: 0,
  ioWrite: 0,
  netRx: 0,
  netTx: 0,
});

describe("useStatsStream / useLogStream 切节点隔离 (W1-2)", () => {
  it("useStatsStream 切换节点时立即取消旧节点订阅、清空旧样本并向新节点发起采样", async () => {
    const { nodeScope, wrapper } = makeNodeWrapper("node-a");
    const signals: { node: string | null; signal?: AbortSignal }[] = [];
    let resolveNodeB!: (s: Sample) => void;

    const source = {
      stats: vi.fn((_name: string, signal?: AbortSignal) => {
        const node = nodeScope.get().nodeId;
        signals.push({ node, signal });
        if (node === "node-a") return Promise.resolve(sampleOf(12));
        return new Promise<Sample>((resolve) => {
          resolveNodeB = resolve;
        });
      }),
    } as unknown as ServicesSource;

    const { result } = renderHook(() => useStatsStream(source, "nginx", true), { wrapper });

    await waitFor(() => expect(result.current.samples).toHaveLength(1));
    expect(result.current.samples[0]?.sample.cpuRate).toBe(12);

    // 切换到 Node B（同名服务 nginx）
    act(() => {
      nodeScope.set({ nodeId: "node-b", label: "Node B" });
    });

    // 旧节点的 AbortSignal 立即被 abort，且旧样本不再暴露给 Node B
    expect(signals[0]?.signal?.aborted).toBe(true);
    expect(result.current.samples).toEqual([]);
    await waitFor(() => expect(signals.some((s) => s.node === "node-b")).toBe(true));

    // Node B 返回样本后只含 Node B 的样本
    act(() => {
      resolveNodeB(sampleOf(88));
    });
    await waitFor(() => expect(result.current.samples).toHaveLength(1));
    expect(result.current.samples[0]?.sample.cpuRate).toBe(88);
  });

  it("useLogStream 切换节点时立即取消旧节点日志请求、清空旧日志并向新节点重新拉取", async () => {
    const { nodeScope, wrapper } = makeNodeWrapper("node-a");
    const calls: { node: string | null; signal?: AbortSignal }[] = [];
    let resolveNodeB!: (chunk: LogChunk) => void;

    const source = {
      logs: vi.fn((_name: string, _q: unknown, signal?: AbortSignal) => {
        const node = nodeScope.get().nodeId;
        calls.push({ node, signal });
        if (node === "node-a") {
          return Promise.resolve({
            lines: [{ at: 1_700_000_000, text: "line-from-a" }],
            cursor: "cur-a",
            cut: false,
          });
        }
        return new Promise<LogChunk>((resolve) => {
          resolveNodeB = resolve;
        });
      }),
    } as unknown as ServicesSource;

    const { result } = renderHook(() => useLogStream(source, "nginx", { tail: 100 }, true), { wrapper });

    await waitFor(() => expect(result.current.lines.map((l) => l.text)).toEqual(["line-from-a"]));
    expect(result.current.loading).toBe(false);

    // 切换到 Node B
    act(() => {
      nodeScope.set({ nodeId: "node-b", label: "Node B" });
    });

    // 旧订阅立即中止，且界面立刻回到 loading、不残留 Node A 日志
    expect(calls[0]?.signal?.aborted).toBe(true);
    expect(result.current.loading).toBe(true);
    expect(result.current.lines).toEqual([]);
    await waitFor(() => expect(calls.some((c) => c.node === "node-b")).toBe(true));

    // Node B 返回后只包含 Node B 的日志
    act(() => {
      resolveNodeB({
        lines: [{ at: 1_700_000_010, text: "line-from-b" }],
        cursor: "cur-b",
        cut: false,
      });
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.lines.map((l) => l.text)).toEqual(["line-from-b"]);
    });
  });
});
