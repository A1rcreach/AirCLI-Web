import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, screen, waitFor } from "@testing-library/react";
import { renderRoute, renderWithProviders } from "../testing/render-with-providers";
import { createTestSettingSource } from "../settings/testing";
import { createTestFactSource, verdict } from "../access/testing";
import { createTestServicesSource, service } from "../modules/services/testing";
import { isMotionReduced } from "../primitive/reduced-motion";
import { SharedPiece, SharedSurface, SharedLayoutGroup } from "./shared-element";
import { sharedId } from "../primitive/shared-id";
import { installStageParallax, parallaxOffset, PARALLAX } from "../primitive/stage-parallax";
import { Button } from "../components/base/Button";

const READS = { "service.list": verdict(true), "service.show": verdict(true), "service.logs": verdict(true), "service.stats": verdict(true) };
/**
 * 确定性帧推进：把 requestAnimationFrame 换成手动队列，测试自己推进帧，
 * 不再依赖真实 rAF 在并行高负载下能否于 waitFor 超时前执行。afterEach 还原。
 */
function installManualFrames() {
  let nextId = 1;
  const queue = new Map<number, FrameRequestCallback>();
  const raf = vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb) => {
    const id = nextId++;
    queue.set(id, cb);
    return id;
  });
  const caf = vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((id) => {
    queue.delete(id);
  });
  return {
    /** 执行当前已排队的全部帧（帧内新排的帧留到下一次推进） */
    flush() {
      const pending = [...queue.values()];
      queue.clear();
      for (const cb of pending) cb(performance.now());
    },
    get pending() {
      return queue.size;
    },
    restore() {
      raf.mockRestore();
      caf.mockRestore();
    },
  };
}

/** 连续挂载两棵完整路由树的用例：并行负载下挂载本身可能超过默认异步等待，放宽等待上限但不放宽断言 */
const ROUTE_MOUNT_WAIT = { timeout: 8000 };

const motionCss = readFileSync(join(import.meta.dirname, "../styles/motion.css"), "utf8");

afterEach(() => {
  delete document.documentElement.dataset.motion;
  for (const v of ["--stage-scroll-y", "--stage-parallax-back", "--stage-parallax-mid", "--stage-parallax-fore"]) document.documentElement.style.removeProperty(v);
});

describe("共享元素无缝变形（第 5 条）", () => {
  it("sharedId 为同一对象的不同部位生成稳定且互不相同的 id", () => {
    expect(sharedId("service", "web", "surface")).toBe("service:web:surface");
    expect(sharedId("service", "web", "orb")).not.toBe(sharedId("service", "web", "title"));
  });

  it("默认情况下共享容器与身份片段挂上 layoutId 形变", async () => {
    await renderWithProviders(
      <SharedLayoutGroup id="t">
        <SharedSurface id="a">
          <SharedPiece id="b">名字</SharedPiece>
        </SharedSurface>
      </SharedLayoutGroup>,
    );
    expect(document.querySelectorAll('[data-shared-motion="on"]').length).toBe(2);
  });

  it("ui.motion=reduce 时降级为普通元素直接切换，不挂形变", async () => {
    await renderWithProviders(
      <SharedSurface id="a">
        <SharedPiece id="b">名字</SharedPiece>
      </SharedSurface>,
      { settingSource: createTestSettingSource({ values: { "ui.motion": "reduce" } }) },
    );
    await waitFor(() => expect(document.documentElement.dataset.motion).toBe("reduce"));
    await waitFor(() => expect(document.querySelectorAll('[data-shared-motion="off"]').length).toBe(2));
    expect(document.querySelector('[data-shared-motion="on"]')).toBeNull();
  });

  it("服务列表卡与服务详情页头共享容器、状态球与名称", async () => {
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" })] });
    const accessSource = createTestFactSource({ ops: READS });
    const { unmount } = await renderRoute("/hosts/local/services", { servicesSource, accessSource });
    await screen.findByText("web", undefined, ROUTE_MOUNT_WAIT);
    expect(document.querySelectorAll('[data-shared-motion="on"]').length).toBeGreaterThanOrEqual(3);
    unmount();

    await renderRoute("/hosts/local/services/web", { servicesSource, accessSource });
    await waitFor(() => expect(document.querySelector("[data-shared-dest]")).not.toBeNull(), ROUTE_MOUNT_WAIT);
    await waitFor(() => expect(document.querySelectorAll('[data-shared-motion="on"]').length).toBeGreaterThanOrEqual(3), ROUTE_MOUNT_WAIT);
    // 页头表面 + 状态球 + 名称
    expect(document.querySelectorAll('[data-shared-motion="on"]').length).toBeGreaterThanOrEqual(3);
  });
});

describe("视差景深层次（第 6 条）", () => {
  const cleanups: Array<() => void> = [];
  let frames: ReturnType<typeof installManualFrames>;
  beforeEach(() => {
    frames = installManualFrames();
  });
  afterEach(() => {
    while (cleanups.length) cleanups.pop()?.();
    frames.restore();
    document.querySelectorAll("main#main, [data-stage-backdrop]").forEach((el) => el.remove());
    delete document.documentElement.dataset.motion;
  });

  function stage(scrollTop: number) {
    const backdrop = document.createElement("div");
    backdrop.setAttribute("data-stage-backdrop", "");
    document.body.appendChild(backdrop);
    const main = document.createElement("main");
    main.id = "main";
    const headGlow = document.createElement("div");
    headGlow.setAttribute("data-head-glow", "");
    main.appendChild(headGlow);
    const region = document.createElement("div");
    region.setAttribute("data-scroll-region", "");
    Object.defineProperty(region, "scrollTop", { value: scrollTop, writable: true, configurable: true });
    main.appendChild(region);
    document.body.appendChild(main);
    return { main, region, backdrop, headGlow };
  }

  it("位移与滚动方向相反、随滚动增大并被上限钳制", () => {
    expect(parallaxOffset(0, 0.07, 26)).toBe(0);
    expect(parallaxOffset(-10, 0.07, 26)).toBe(0);
    expect(parallaxOffset(100, 0.07, 26)).toBe(-7);
    expect(parallaxOffset(100000, 0.07, 26)).toBe(-26);
    expect(PARALLAX.back.max).toBeGreaterThan(PARALLAX.mid.max);
  });

  it("主舞台滚动区滚动时仅写入叶子视觉层，绝不污染 documentElement 触发整树样式重算", async () => {
    const { main, region, backdrop, headGlow } = stage(200);
    const off = installStageParallax();
    cleanups.push(off, () => main.remove(), () => backdrop.remove());
    region.dispatchEvent(new Event("scroll"));
    expect(frames.pending).toBe(1);
    frames.flush();
    expect(backdrop.style.getPropertyValue("--stage-parallax-back")).toBe("-14px");
    expect(headGlow.style.getPropertyValue("--stage-parallax-mid")).toBe("-7px");
    // 防闪守卫：绝不向 <html> 写任何滚动 CSS 变量
    expect(document.documentElement.style.getPropertyValue("--stage-scroll-y")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--stage-parallax-back")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--stage-parallax-mid")).toBe("");
    off();
    expect(backdrop.style.getPropertyValue("--stage-parallax-back")).toBe("0px");
    expect(headGlow.style.getPropertyValue("--stage-parallax-mid")).toBe("0px");
    main.remove();
    backdrop.remove();
  });

  it("舞台之外的滚动（如侧栏）不影响视差变量", async () => {
    const { main, backdrop } = stage(0);
    const outside = document.createElement("div");
    outside.setAttribute("data-scroll-region", "");
    Object.defineProperty(outside, "scrollTop", { value: 300, configurable: true });
    document.body.appendChild(outside);
    const off = installStageParallax();
    cleanups.push(off, () => main.remove(), () => backdrop.remove(), () => outside.remove());
    outside.dispatchEvent(new Event("scroll"));
    frames.flush();
    frames.flush();
    expect(backdrop.style.getPropertyValue("--stage-parallax-back")).toBe("0px");
    off();
    main.remove();
    backdrop.remove();
    outside.remove();
  });

  it("ui.motion=reduce 时视差归零", async () => {
    const { main, region, backdrop, headGlow } = stage(400);
    document.documentElement.dataset.motion = "reduce";
    expect(isMotionReduced()).toBe(true);
    const off = installStageParallax();
    cleanups.push(off, () => main.remove(), () => backdrop.remove());
    region.dispatchEvent(new Event("scroll"));
    frames.flush();
    frames.flush();
    expect(backdrop.style.getPropertyValue("--stage-parallax-back")).toBe("0px");
    expect(headGlow.style.getPropertyValue("--stage-parallax-mid")).toBe("0px");
    off();
    main.remove();
    backdrop.remove();
  });

  it("CSS 中仅背景与页头光晕叶子层使用 translate，绝不对前景滚动容器施加 translate", () => {
    expect(motionCss).toContain("translate: 0 var(--stage-parallax-back, 0px)");
    expect(motionCss).toContain("translate: 0 var(--stage-parallax-mid, 0px)");
    expect(motionCss).not.toContain("[data-stage-fore]");
    expect(motionCss).toMatch(/:root\[data-motion="reduce"\][^{]*\[data-head-glow\][^{]*\{\s*translate: none;/);
  });
});

describe("光影交互编排（第 7 条）", () => {
  // 光影监听已由 AppProviders 的 StageEffects 在渲染时全局安装
  let frames: ReturnType<typeof installManualFrames>;
  beforeEach(() => {
    frames = installManualFrames();
  });
  afterEach(() => {
    frames.restore();
  });
  const rect = (left: number, top: number) => ({ left, top, width: 100, height: 40, right: left + 100, bottom: top + 40, x: left, y: top, toJSON: () => ({}) });

  it("按钮带有光影层，指针移动写入 --pointer-x / --pointer-y", async () => {
    await renderWithProviders(<Button variant="primary">保存</Button>);
    const btn = screen.getByRole("button", { name: "保存" });
    expect(btn).toHaveAttribute("data-light", "primary");
    expect(btn.querySelector(":scope > [data-light-layer]")).not.toBeNull();
    vi.spyOn(btn, "getBoundingClientRect").mockReturnValue(rect(10, 20));
    btn.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 40, clientY: 30 }));
    expect(frames.pending).toBeGreaterThanOrEqual(1);
    act(() => frames.flush());
    expect(btn.style.getPropertyValue("--pointer-x")).toBe("30.0px");
    expect(btn.style.getPropertyValue("--pointer-y")).toBe("10.0px");
  });

  it("按下时从触点生成波纹，键盘触发的 click 从中心生成", async () => {
    await renderWithProviders(<Button>执行</Button>);
    const btn = screen.getByRole("button", { name: "执行" });
    vi.spyOn(btn, "getBoundingClientRect").mockReturnValue(rect(0, 0));
    act(() => {
      btn.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 12, clientY: 8 }));
    });
    let ripples = btn.querySelectorAll(".light-ripple");
    expect(ripples.length).toBe(1);
    expect((ripples[0] as HTMLElement).style.getPropertyValue("--ripple-x")).toBe("12.0px");

    Object.defineProperty(btn, "clientWidth", { value: 100, configurable: true });
    Object.defineProperty(btn, "clientHeight", { value: 40, configurable: true });
    act(() => {
      btn.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    });
    ripples = btn.querySelectorAll(".light-ripple");
    expect(ripples.length).toBe(2);
    expect((ripples[1] as HTMLElement).style.getPropertyValue("--ripple-x")).toBe("50.0px");
    expect((ripples[1] as HTMLElement).style.getPropertyValue("--ripple-y")).toBe("20.0px");
  });

  it("不可用按钮不产生波纹；减弱动态效果下关闭波纹", async () => {
    await renderWithProviders(
      <>
        <Button unavailableReason="没有权限">禁用</Button>
        <Button>普通</Button>
      </>,
    );
    const disabled = screen.getByRole("button", { name: /禁用/ });
    act(() => {
      disabled.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 1, clientY: 1 }));
    });
    expect(disabled.querySelectorAll(".light-ripple").length).toBe(0);

    document.documentElement.dataset.motion = "reduce";
    const normal = screen.getByRole("button", { name: "普通" });
    act(() => {
      normal.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 1, clientY: 1 }));
    });
    expect(normal.querySelectorAll(".light-ripple").length).toBe(0);
  });

  it("波纹关键帧只动 transform / opacity，五套主题都定义了光源令牌", () => {
    const start = motionCss.lastIndexOf("@keyframes light-ripple {");
    const body = motionCss.slice(start, motionCss.indexOf("\n}", start));
    const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
    expect(props.length).toBeGreaterThan(0);
    expect(props.filter((p) => p !== "transform" && p !== "opacity")).toEqual([]);
    const tokensCssText = readFileSync(join(import.meta.dirname, "../styles/tokens.css"), "utf8");
    for (const theme of ["dark", "light", "glass", "violet", "slate"]) {
      const idx = tokensCssText.indexOf('[data-theme="' + theme + '"] {');
      expect(idx, theme).toBeGreaterThan(-1);
      const block = tokensCssText.slice(idx, tokensCssText.indexOf("}", idx));
      for (const tok of ["--light-follow", "--light-ripple-core", "--light-ripple-edge", "--light-follow-on-solid", "--light-ripple-on-solid"]) expect(block, theme + " " + tok).toContain(tok);
    }
  });
});
