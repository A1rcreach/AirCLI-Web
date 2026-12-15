import { describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { usePagedResource, type Page } from "./use-paged-resource";

/** 三页：[1,2] → [3,4] → [5]；游标就是下一页的起点 */
const pages = (calls: (string | null)[]) => async (cursor: string | null): Promise<Page<number>> => {
  calls.push(cursor);
  const start = cursor === null ? 0 : Number(cursor);
  const items = [start + 1, start + 2].filter((n) => n <= 5);
  return { items, next: start + 2 < 5 ? String(start + 2) : null };
};

describe("usePagedResource", () => {
  it("第一页之后按游标追加，到头后 hasMore 为 false", async () => {
    const calls: (string | null)[] = [];
    const { result } = renderHook(() => usePagedResource(pages(calls), []));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.status === "ready" && result.current.data).toEqual([1, 2]);
    expect(result.current.hasMore).toBe(true);
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.status === "ready" && result.current.data).toEqual([1, 2, 3, 4]));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.status === "ready" && result.current.data).toEqual([1, 2, 3, 4, 5]));
    expect(result.current.hasMore).toBe(false);
    act(() => result.current.loadMore());
    expect(calls).toEqual([null, "2", "4"]);
  });

  it("条件变化或重读时从第一页重新开始，后续页作废", async () => {
    const calls: (string | null)[] = [];
    const { result, rerender } = renderHook(({ q }) => usePagedResource(pages(calls), [q]), { initialProps: { q: "a" } });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.status === "ready" && result.current.data.length).toBe(4));
    rerender({ q: "b" });
    await waitFor(() => expect(result.current.status === "ready" && !result.current.refreshing && result.current.data).toEqual([1, 2]));
    expect(result.current.hasMore).toBe(true);
    act(() => result.current.reload());
    await waitFor(() => expect(calls.filter((c) => c === null)).toHaveLength(3));
    await waitFor(() => expect(result.current.status === "ready" && result.current.data).toEqual([1, 2]));
  });

  it("读下一页失败：已读到的页保留，错误可见，再调一次重试", async () => {
    let failNext = true;
    const load = async (cursor: string | null): Promise<Page<number>> => {
      if (cursor === null) return { items: [1], next: "x" };
      if (failNext) throw new Error("boom");
      return { items: [2], next: null };
    };
    const { result } = renderHook(() => usePagedResource(load, []));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    act(() => result.current.loadMore());
    await waitFor(() => expect(String(result.current.moreError)).toContain("boom"));
    expect(result.current.status === "ready" && result.current.data).toEqual([1]);
    expect(result.current.hasMore).toBe(true);
    failNext = false;
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.status === "ready" && result.current.data).toEqual([1, 2]));
    expect(result.current.moreError).toBeUndefined();
  });
});
