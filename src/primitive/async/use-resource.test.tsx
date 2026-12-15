import { describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useResource } from "./use-resource";

describe("useResource", () => {
  it("读取成功、重新加载时保留旧数据", async () => {
    let n = 0;
    const { result } = renderHook(() => useResource(async () => ++n, []));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current).toMatchObject({ status: "ready", data: 1 }));
    act(() => result.current.reload());
    expect(result.current).toMatchObject({ status: "ready", data: 1, refreshing: true });
    await waitFor(() => expect(result.current).toMatchObject({ status: "ready", data: 2, refreshing: false }));
  });

  it("失败给出错误；依赖变化时丢弃旧请求的结果", async () => {
    const resolvers: ((v: string) => void)[] = [];
    const { result, rerender } = renderHook(({ k }) => useResource(() => new Promise<string>((r) => resolvers.push(r)), [k]), { initialProps: { k: "a" } });
    rerender({ k: "b" });
    act(() => resolvers[0]?.("old"));
    act(() => resolvers[1]?.("new"));
    await waitFor(() => expect(result.current).toMatchObject({ status: "ready", data: "new" }));
    const failing = renderHook(() => useResource(() => Promise.reject(new Error("x")), []));
    await waitFor(() => expect(failing.result.current.status).toBe("error"));
  });
});
