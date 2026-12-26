import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SplitResizeHandle } from "./SplitResizeHandle";
import { SPLIT_STORAGE_PREFIX, clearSplitSize, readSplitSize, writeSplitSize } from "../../primitive/split-size";

describe("SplitResizeHandle & split-size", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("split-size 按 min/max 钳制并持久化到 localStorage", () => {
    expect(readSplitSize("inspector", 368, 280, 640)).toBe(368);
    writeSplitSize("inspector", 512);
    expect(localStorage.getItem(SPLIT_STORAGE_PREFIX + "inspector")).toBe("512");
    expect(readSplitSize("inspector", 368, 280, 640)).toBe(512);

    // 越界值会被钳制
    localStorage.setItem(SPLIT_STORAGE_PREFIX + "inspector", "9999");
    expect(readSplitSize("inspector", 368, 280, 640)).toBe(640);

    clearSplitSize("inspector");
    expect(readSplitSize("inspector", 368, 280, 640)).toBe(368);
  });

  it("支持指针拖拽（right 与 left 方向）与双击恢复默认", () => {
    const onChange = vi.fn();
    const onReset = vi.fn();
    const onDraggingChange = vi.fn();

    const { rerender } = render(
      <SplitResizeHandle
        value={300}
        min={220}
        max={460}
        direction="right"
        label="调整服务分栏"
        onChange={onChange}
        onReset={onReset}
        onDraggingChange={onDraggingChange}
      />,
    );

    const sep = screen.getByRole("separator", { name: "调整服务分栏" });
    expect(sep).toHaveAttribute("aria-valuemin", "220");
    expect(sep).toHaveAttribute("aria-valuemax", "460");
    expect(sep).toHaveAttribute("aria-valuenow", "300");

    fireEvent.pointerDown(sep, { button: 0, clientX: 300, pointerId: 1 });
    expect(onDraggingChange).toHaveBeenCalledWith(true);
    fireEvent.pointerMove(sep, { clientX: 345, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(345);
    fireEvent.pointerUp(sep, { pointerId: 1 });
    expect(onDraggingChange).toHaveBeenLastCalledWith(false);

    fireEvent.doubleClick(sep);
    expect(onReset).toHaveBeenCalledTimes(1);

    // direction="left"（停靠右侧检查器）：向左拖动 clientX 减小 -> 宽度增大
    onChange.mockClear();
    rerender(
      <SplitResizeHandle
        value={368}
        min={280}
        max={640}
        direction="left"
        label="调整详情宽度"
        onChange={onChange}
        onReset={onReset}
      />,
    );
    const leftSep = screen.getByRole("separator", { name: "调整详情宽度" });
    fireEvent.pointerDown(leftSep, { button: 0, clientX: 800, pointerId: 2 });
    fireEvent.pointerMove(leftSep, { clientX: 760, pointerId: 2 });
    expect(onChange).toHaveBeenLastCalledWith(408);
    fireEvent.pointerUp(leftSep, { pointerId: 2 });
  });

  it("支持键盘方向键微调、Shift 加速、Home/End 与 Enter 重置", () => {
    const onChange = vi.fn();
    const onReset = vi.fn();

    render(
      <SplitResizeHandle
        value={300}
        min={220}
        max={460}
        direction="right"
        label="调整宽度"
        step={16}
        onChange={onChange}
        onReset={onReset}
      />,
    );

    const sep = screen.getByRole("separator", { name: "调整宽度" });
    fireEvent.keyDown(sep, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith(316);

    fireEvent.keyDown(sep, { key: "ArrowLeft", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(252);

    fireEvent.keyDown(sep, { key: "Home" });
    expect(onChange).toHaveBeenLastCalledWith(220);

    fireEvent.keyDown(sep, { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith(460);

    fireEvent.keyDown(sep, { key: "Enter" });
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
