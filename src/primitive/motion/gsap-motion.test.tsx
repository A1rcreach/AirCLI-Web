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

  it("首次挂载在绘制前同步预置初态，杜绝 1→0→1 首帧闪烁并在卸载时干净还原", () => {
    const { container, unmount } = render(<SampleStage />);
    const items = container.querySelectorAll<HTMLElement>("[data-item]");
    expect(items.length).toBe(2);
    // 无论 GSAP 是否已同步就绪，首帧绘制前目标都已被预置为初始入场态（不会以 opacity:1 闪一帧再跳回 0）
    for (const item of items) {
      expect(item.style.opacity).toBe("0");
    }
    unmount();
  });

  it("减弱动态下各 Hook 正常挂载、立即定位弧环偏移并干净卸载", () => {
    document.documentElement.dataset.motion = "reduce";
    const { container, unmount } = render(<SampleStage />);
    const circle = container.querySelector("circle");
    expect(circle?.style.strokeDashoffset).toBe("120");
    unmount();
  });
});
