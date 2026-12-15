import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { usePoll } from "./use-poll";

describe("usePoll", () => {
  afterEach(() => vi.useRealTimers());

  it("按间隔调用 reload，卸载后停止", () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    const { unmount } = renderHook(() => usePoll(reload, 10_000));
    vi.advanceTimersByTime(9_999);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(20_000);
    expect(reload).toHaveBeenCalledTimes(3);
    unmount();
    vi.advanceTimersByTime(30_000);
    expect(reload).toHaveBeenCalledTimes(3);
  });

  it("标签页在后台时跳过", () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    renderHook(() => usePoll(reload, 1_000));
    vi.advanceTimersByTime(5_000);
    expect(reload).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    vi.advanceTimersByTime(1_000);
    expect(reload).toHaveBeenCalledTimes(1);
    hidden.mockRestore();
  });
});
