import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MetricFlow } from "./MetricFlow";

describe("MetricFlow", () => {
  afterEach(() => {
    delete document.documentElement.dataset.motion;
  });

  it("正常渲染整数、小数与前后缀并保持等宽 tabular-nums", () => {
    const { rerender } = render(<MetricFlow value={42} suffix="%" />);
    const el = screen.getByText("42%");
    expect(el.className).toContain("tabular-nums");

    rerender(<MetricFlow value={68.34} decimals={1} prefix="~" suffix="%" />);
    expect(screen.getByText("~68.3%")).toBeInTheDocument();
  });

  it("无值或非有限数时回退到占位符", () => {
    const { rerender } = render(<MetricFlow value={undefined} fallback="—" />);
    expect(screen.getByText("—")).toHaveAttribute("data-metric-flow", "empty");

    rerender(<MetricFlow value={Number.NaN} fallback="N/A" />);
    expect(screen.getByText("N/A")).toBeInTheDocument();
  });

  it("减弱动态模式下强制静态渲染", () => {
    document.documentElement.dataset.motion = "reduce";
    render(<MetricFlow value={99.5} decimals={1} />);
    expect(screen.getByText("99.5")).toHaveAttribute("data-metric-flow", "static");
  });
});
