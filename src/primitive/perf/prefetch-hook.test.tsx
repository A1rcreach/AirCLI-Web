// @vitest-environment jsdom
import { StrictMode, createElement } from "react";
import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetPrefetchRegistry, useIntentPrefetch } from "./prefetch";

function Probe({ prefetch }: { prefetch: () => void }) {
  const handlers = useIntentPrefetch({
    key: "host:hook-strict",
    prefetch,
    delayMs: 65,
    nav: { connection: { saveData: false } },
  });
  return createElement("button", {
    "data-testid": "probe",
    onPointerEnter: handlers.onPointerEnter,
    onFocus: handlers.onFocus,
  });
}

describe("useIntentPrefetch 激活租约（真实 StrictMode）", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetPrefetchRegistry();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetPrefetchRegistry();
  });

  it("StrictMode mount → cleanup → remount 后悬停预取仍会执行", () => {
    const prefetch = vi.fn();
    const { getByTestId, unmount } = render(
      createElement(StrictMode, null, createElement(Probe, { prefetch })),
    );
    const el = getByTestId("probe");
    act(() => {
      fireEvent.pointerEnter(el);
      vi.advanceTimersByTime(65);
    });
    expect(prefetch).toHaveBeenCalledTimes(1);

    // 真正卸载：挂起的定时器被取消，之后不再发出预取
    act(() => {
      fireEvent.pointerEnter(el);
    });
    unmount();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(prefetch).toHaveBeenCalledTimes(1);
  });
});
