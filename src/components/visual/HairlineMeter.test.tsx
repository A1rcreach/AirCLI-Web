import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HairlineMeter } from "./HairlineMeter";

describe("HairlineMeter", () => {
  it("渲染 progressbar 并正确夹紧百分比与 ARIA 属性", () => {
    render(<HairlineMeter value={64.26} label="CPU 使用率" />);
    const bar = screen.getByRole("progressbar", { name: "CPU 使用率" });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-valuenow", "64.3");
    expect(bar).toHaveAttribute("data-state", "active");
  });

  it("支持超过 100 或负数输入自动夹紧到 0~100", () => {
    const { rerender } = render(<HairlineMeter value={145} label="内存" />);
    expect(screen.getByRole("progressbar", { name: "内存" })).toHaveAttribute("aria-valuenow", "100");

    rerender(<HairlineMeter value={-12} label="内存" />);
    expect(screen.getByRole("progressbar", { name: "内存" })).toHaveAttribute("aria-valuenow", "0");
  });

  it("无数据或显式 offline 态时渲染离线暗轨且不输出 aria-valuenow", () => {
    const { rerender } = render(<HairlineMeter label="磁盘" />);
    const bar = screen.getByRole("progressbar", { name: "磁盘" });
    expect(bar).toHaveAttribute("data-state", "offline");
    expect(bar).not.toHaveAttribute("aria-valuenow");

    rerender(<HairlineMeter value={50} offline label="磁盘" />);
    expect(screen.getByRole("progressbar", { name: "磁盘" })).toHaveAttribute("data-state", "offline");
  });

  it("支持 xs/sm 尺寸与不同语义 tone", () => {
    const { container } = render(<HairlineMeter value={92} size="sm" tone="auto" glow />);
    expect(container.querySelector(".h-\\[3px\\]")).not.toBeNull();
  });
});
