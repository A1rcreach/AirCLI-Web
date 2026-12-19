import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { useRef } from "react";
import {
  CINEMATIC_DURATION,
  CINEMATIC_EASE,
  CINEMATIC_STAGGER,
  runCinematicContext,
  useCinematicReveal,
  useOpticalArcTween,
  useStaggerEntrance,
} from "./index";

function SampleStage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const arcRef = useRef<SVGCircleElement>(null);

  useCinematicReveal(heroRef);
  useStaggerEntrance(containerRef, { selector: "[data-item]" });
  useOpticalArcTween(arcRef, 120, 200, true);

  return (
    <div ref={containerRef}>
      <div ref={heroRef} data-item="">
        hero
      </div>
      <div data-item="">panel</div>
      <svg>
        <circle ref={arcRef} />
      </svg>
    </div>
  );
}

describe("GSAP 自有动效抽象层", () => {
  afterEach(() => {
    delete document.documentElement.dataset.motion;
  });

  it("导出统一电影节拍器常量", () => {
    expect(CINEMATIC_EASE.entrance).toBeTruthy();
    expect(CINEMATIC_DURATION.stage).toBeGreaterThan(0);
    expect(CINEMATIC_STAGGER.stage).toBeGreaterThan(0);
  });

  it("减弱动态模式下 runCinematicContext 跳过补间执行", () => {
    document.documentElement.dataset.motion = "reduce";
    const build = vi.fn();
    const el = document.createElement("div");
    const handle = runCinematicContext(el, build);
    expect(build).not.toHaveBeenCalled();
    handle.revert();
  });

  it("减弱动态下各 Hook 正常挂载、立即定位弧环偏移并干净卸载", () => {
    document.documentElement.dataset.motion = "reduce";
    const { container, unmount } = render(<SampleStage />);
    const circle = container.querySelector("circle");
    expect(circle?.style.strokeDashoffset).toBe("120");
    unmount();
  });
});
