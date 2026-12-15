import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SplitView } from "./SplitView";

describe("SplitView", () => {
  it("分隔条是 separator，方向键按步长调宽并夹在范围内；松手才回调", () => {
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

  it("only 时只渲染一栏，没有分隔条", () => {
    render(<SplitView label="调宽" width={360} min={280} max={640} step={20} onResize={() => undefined} only="end" start={<p>左</p>} end={<p>右</p>} />);
    expect(screen.queryByText("左")).toBeNull();
    expect(screen.getByText("右")).toBeInTheDocument();
    expect(screen.queryByRole("separator")).toBeNull();
  });
});
