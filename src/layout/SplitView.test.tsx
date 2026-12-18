import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SplitView } from "./SplitView";

describe("SplitView 分栏布局容器", () => {
  it("方向键按步长调整分栏宽度并在极值边界截断", () => {
    const onResize = vi.fn();
    const { rerender } = render(<SplitView label="调宽" width={360} min={280} max={400} step={20} onResize={onResize} start={<p>左</p>} end={<p>右</p>} />);
    const sep = screen.getByRole("separator", { name: "调宽" });
    expect(sep).toHaveAttribute("aria-valuenow", "360");
    fireEvent.keyDown(sep, { key: "ArrowRight" });
    expect(onResize).toHaveBeenLastCalledWith(380);
    rerender(<SplitView label="调宽" width={400} min={280} max={400} step={20} onResize={onResize} start={<p>左</p>} end={<p>右</p>} />);
    fireEvent.keyDown(screen.getByRole("separator"), { key: "ArrowRight" });
    expect(onResize).toHaveBeenCalledTimes(1);
  });

  it("指针拖拽分隔条仅在松手时提交最终宽度", () => {
    const onResize = vi.fn();
    render(<SplitView label="调宽" width={320} min={280} max={480} step={20} onResize={onResize} start={<p>左</p>} end={<p>右</p>} />);
    const sep = screen.getByRole("separator", { name: "调宽" });
    fireEvent.pointerDown(sep, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(sep, { clientX: 160, pointerId: 1 });
    expect(sep).toHaveAttribute("aria-valuenow", "380");
    expect(onResize).not.toHaveBeenCalled();
    fireEvent.pointerUp(sep, { clientX: 160, pointerId: 1 });
    expect(onResize).toHaveBeenCalledTimes(1);
    expect(onResize).toHaveBeenLastCalledWith(380);
  });

  it("指定单栏模式时仅渲染目标栏并隐藏分隔条", () => {
    render(<SplitView label="调宽" width={360} min={280} max={640} step={20} onResize={() => undefined} only="end" start={<p>左</p>} end={<p>右</p>} />);
    expect(screen.queryByText("左")).toBeNull();
    expect(screen.getByText("右")).toBeInTheDocument();
    expect(screen.queryByRole("separator")).toBeNull();
  });
});
