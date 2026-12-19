import { describe, expect, it, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MotionConfig } from "motion/react";
import { SpatialPushPullStage } from "./SpatialPushPullStage";

afterEach(() => {
  delete document.documentElement.dataset.motion;
});

describe("SpatialPushPullStage", () => {
  it("首帧挂载方向为 0，随后向右/向左切换视图分别产生 +1 推入与 -1 拉回方向", () => {
    const { rerender, container } = render(
      <MotionConfig reducedMotion="never">
        <SpatialPushPullStage activeIndex={0} activeKey="overview">
          <span>概览</span>
        </SpatialPushPullStage>
      </MotionConfig>,
    );

    const stage0 = container.querySelector("[data-spatial-stage]");
    expect(stage0?.getAttribute("data-spatial-direction")).toBe("0");
    expect(stage0?.getAttribute("data-spatial-key")).toBe("overview");
    expect(screen.getByText("概览")).toBeTruthy();

    rerender(
      <MotionConfig reducedMotion="never">
        <SpatialPushPullStage activeIndex={2} activeKey="metrics">
          <span>指标</span>
        </SpatialPushPullStage>
      </MotionConfig>,
    );
    const stage1 = container.querySelector("[data-spatial-stage]");
    expect(stage1?.getAttribute("data-spatial-direction")).toBe("1");
    expect(stage1?.getAttribute("data-spatial-key")).toBe("metrics");
    expect(screen.getByText("指标")).toBeTruthy();

    rerender(
      <MotionConfig reducedMotion="never">
        <SpatialPushPullStage activeIndex={1} activeKey="logs">
          <span>日志</span>
        </SpatialPushPullStage>
      </MotionConfig>,
    );
    const stage2 = container.querySelector("[data-spatial-stage]");
    expect(stage2?.getAttribute("data-spatial-direction")).toBe("-1");
    expect(stage2?.getAttribute("data-spatial-key")).toBe("logs");
  });

  it("减弱动效开启时方向归零并直接静止呈现", () => {
    document.documentElement.dataset.motion = "reduce";
    const { rerender, container } = render(
      <SpatialPushPullStage activeIndex={0} activeKey="overview">
        <span>概览</span>
      </SpatialPushPullStage>,
    );
    rerender(
      <SpatialPushPullStage activeIndex={3} activeKey="terminal">
        <span>终端</span>
      </SpatialPushPullStage>,
    );
    const stage = container.querySelector("[data-spatial-stage]");
    expect(stage?.getAttribute("data-spatial-direction")).toBe("0");
    expect(screen.getByText("终端")).toBeTruthy();
  });
});
