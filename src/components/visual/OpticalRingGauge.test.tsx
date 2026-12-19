import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { OpticalRingGauge } from "./OpticalRingGauge";

describe("OpticalRingGauge 光学弧形仪表", () => {
  it("在线态渲染精确百分比、标签、副说明与呼吸弧端光珠", () => {
    const { container } = render(
      <OpticalRingGauge label="CPU" value={42.3} subtext="负载 1.51" tone="cpu" />,
    );
    expect(screen.getByText("42.3")).toBeInTheDocument();
    expect(screen.getByText("CPU")).toBeInTheDocument();
    expect(screen.getByText("负载 1.51")).toBeInTheDocument();
    expect(container.querySelector("[data-optical-ring='cpu']")).toHaveAttribute("data-state", "active");
    expect(container.querySelector(".ac-ring-tip-breathe")).not.toBeNull();
  });

  it("离线态呈静谧虚线暗环，不渲染呼吸光珠与伪百分比", () => {
    const { container } = render(
      <OpticalRingGauge label="内存" value={52.3} offline tone="memory" />,
    );
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(container.querySelector("[data-optical-ring='memory']")).toHaveAttribute("data-state", "offline");
    expect(container.querySelector(".ac-ring-tip-breathe")).toBeNull();
  });
});
