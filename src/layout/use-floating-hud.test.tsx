import { useRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { PerfHudPlacement } from "../runtime/perf/hudPlacement";
import { useFloatingHud } from "./use-floating-hud";

function TestHud({
  placement = { kind: "corner", corner: "bottom-right" },
  onCommit,
}: {
  placement?: PerfHudPlacement;
  onCommit: (next: PerfHudPlacement) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const hud = useFloatingHud({
    ref,
    placement,
    onCommitPlacement: onCommit,
    placedDatasetKey: "hudPlaced",
  });
  return (
    <div ref={ref} data-testid="hud-root">
      <div data-testid="hud-handle" {...hud.handleProps}>
        drag
      </div>
    </div>
  );
}

describe("useFloatingHud（零回流 60/120fps 拖拽）", () => {
  it("pointerdown 一次性缓存几何与样式，pointermove 全程零 getBoundingClientRect / getComputedStyle 并维护 data-dragging", () => {
    const onCommit = vi.fn();
    const rafCallbacks: FrameRequestCallback[] = [];
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    const cafSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    render(<TestHud onCommit={onCommit} />);
    const root = screen.getByTestId("hud-root");
    const handle = screen.getByTestId("hud-handle");

    const rectSpy = vi.spyOn(root, "getBoundingClientRect").mockReturnValue({
      width: 460,
      height: 500,
      top: 0,
      left: 0,
      right: 460,
      bottom: 500,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const styleSpy = vi.spyOn(window, "getComputedStyle");

    // 1. pointerdown：缓存尺寸和样式，同步标记 data-dragging="true"
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 600, clientY: 300 });
    expect(root.dataset.dragging).toBe("true");
    const rectCallsAfterDown = rectSpy.mock.calls.length;
    const styleCallsAfterDown = styleSpy.mock.calls.length;
    expect(rectCallsAfterDown).toBeGreaterThanOrEqual(1);

    // 2. 连续多次 pointermove：严格零回流（不再调用 getBoundingClientRect 与 getComputedStyle）
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 520, clientY: 260 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 480, clientY: 220 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 440, clientY: 180 });
    expect(rectSpy.mock.calls.length).toBe(rectCallsAfterDown);
    expect(styleSpy.mock.calls.length).toBe(styleCallsAfterDown);

    // rAF 合批只排入一帧，刷新后写入 translate3d
    expect(rafCallbacks.length).toBe(1);
    rafCallbacks.shift()?.(16);
    expect(root.style.transform).toMatch(/^translate3d\(/);

    // 3. pointerup：清理 data-dragging 并提交最终锚点
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 440, clientY: 180 });
    expect(root.dataset.dragging).toBeUndefined();
    expect(onCommit).toHaveBeenCalledTimes(1);

    rafSpy.mockRestore();
    cafSpy.mockRestore();
    rectSpy.mockRestore();
    styleSpy.mockRestore();
  });

  it("拖拽途中触发 lostPointerCapture 时对称清理 data-dragging 状态", () => {
    const onCommit = vi.fn();
    render(<TestHud onCommit={onCommit} />);
    const root = screen.getByTestId("hud-root");
    const handle = screen.getByTestId("hud-handle");

    fireEvent.pointerDown(handle, { button: 0, pointerId: 7, clientX: 200, clientY: 200 });
    expect(root.dataset.dragging).toBe("true");

    fireEvent.lostPointerCapture(handle, { pointerId: 7 });
    expect(root.dataset.dragging).toBeUndefined();
  });
});
