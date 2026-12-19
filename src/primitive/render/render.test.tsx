import { afterEach, describe, expect, it, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import {
  CssSilkAuroraStrategy,
  MainThreadWebGLStrategy,
  OffscreenCanvasWorkerStrategy,
  RenderCapabilityProbe,
  RenderRegistry,
  deriveRenderCapability,
  isMobileWebKit,
  probeCspAllowsWorker,
  resetRenderCapabilityCache,
  type AuroraRenderMountOptions,
  type AuroraRenderStrategy,
  type AuroraRendererSession,
  type AuroraQualityParams,
} from "./index";

const FULL_QUALITY: AuroraQualityParams = { renderScale: 1, detail: 1, maxFps: 48 };
import { AuroraShaderStage } from "../../components/visual/AuroraShaderStage";

afterEach(() => {
  cleanup();
  resetRenderCapabilityCache(null);
  delete document.documentElement.dataset.materialTier;
  delete document.documentElement.dataset.motion;
  delete document.documentElement.dataset.theme;
  vi.useRealTimers();
});

describe("RenderCapabilityProbe 渲染能力探测矩阵", () => {
  it("一次性探测并冻结返回不可变能力对象", () => {
    const probe = new RenderCapabilityProbe();
    const cap = probe.probe({
      mainThreadWebGL: true,
      offscreenTransfer: true,
      cspAllowsWorker: true,
      workerWebGL: true,
      supportsBackdropBlur: true,
      now: () => 1700000000000,
    });

    expect(Object.isFrozen(cap)).toBe(true);
    expect(cap.recommendedStrategy).toBe("worker-webgl");
    expect(cap.maxMaterialTier).toBe(2);
    expect(cap.reason).toBe("worker-webgl-ready");
    expect(cap.probedAt).toBe(1700000000000);

    // 缓存命中返回同一对象引用
    const first = probe.getCached();
    const second = probe.getCached();
    expect(first).toBe(second);
    expect(Object.isFrozen(first)).toBe(true);
  });

  it("iOS Safari / Mobile WebKit 自动跳过 Worker 离屏 WebGL 并回落主线程 WebGL", () => {
    const iosUa =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
    expect(isMobileWebKit({ userAgent: iosUa })).toBe(true);
    expect(isMobileWebKit({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", platform: "MacIntel", maxTouchPoints: 5 })).toBe(true);

    const probe = new RenderCapabilityProbe();
    const cap = probe.probe({
      userAgent: iosUa,
      mainThreadWebGL: true,
      offscreenTransfer: true,
      cspAllowsWorker: true,
      supportsBackdropBlur: true,
    });

    expect(cap.workerWebGL).toBe(false);
    expect(cap.recommendedStrategy).toBe("main-webgl");
    expect(cap.maxMaterialTier).toBe(2);
    expect(cap.reason).toContain("mobile-webkit");
  });

  it("CSP 禁止 Worker（捕获 SecurityError）时安全回落主线程 WebGL，不抛出未捕获异常", () => {
    const allowed = probeCspAllowsWorker({
      probeWorkerCsp: () => {
        throw new DOMException("Refused to create a worker", "SecurityError");
      },
    });
    expect(allowed).toBe(false);

    const cap = deriveRenderCapability({
      mainThreadWebGL: true,
      offscreenTransfer: true,
      cspAllowsWorker: false,
      workerWebGL: false,
      supportsBackdropBlur: true,
    });
    expect(cap.recommendedStrategy).toBe("main-webgl");
    expect(cap.reason).toBe("main-webgl:csp-worker-blocked");
  });

  it("无 WebGL 时推荐 css-silk 完整视觉等价策略并封顶材质为 Tier 1（无 backdrop-filter 时封顶 Tier 0）", () => {
    const capTier1 = deriveRenderCapability({
      mainThreadWebGL: false,
      offscreenTransfer: false,
      cspAllowsWorker: false,
      workerWebGL: false,
      supportsBackdropBlur: true,
    });
    expect(capTier1.recommendedStrategy).toBe("css-silk");
    expect(capTier1.maxMaterialTier).toBe(1);

    const capTier0 = deriveRenderCapability({
      mainThreadWebGL: false,
      offscreenTransfer: false,
      cspAllowsWorker: false,
      workerWebGL: false,
      supportsBackdropBlur: false,
    });
    expect(capTier0.recommendedStrategy).toBe("css-silk");
    expect(capTier0.maxMaterialTier).toBe(0);
  });
});

describe("三套渲染策略（Worker / MainThread WebGL / CSS Silk）", () => {
  it("OffscreenCanvasWorkerStrategy 在 Worker 超时或 fallback 时清理并触发 onFatalFallback", () => {
    vi.useFakeTimers();
    const terminated = vi.fn();
    const posted: unknown[] = [];
    const fakeWorker = {
      onmessage: null as ((event: MessageEvent) => void) | null,
      onerror: null as (() => void) | null,
      postMessage: (msg: unknown) => posted.push(msg),
      terminate: terminated,
    } as unknown as Worker;

    const canvas = document.createElement("canvas");
    Object.defineProperty(canvas, "transferControlToOffscreen", {
      value: () => ({ width: 100, height: 100 }),
    });
    const host = document.createElement("div");
    const states: string[] = [];
    const onFatalFallback = vi.fn();

    const strategy = new OffscreenCanvasWorkerStrategy({
      readyTimeoutMs: 500,
      createWorker: () => fakeWorker,
    });

    const session = strategy.mount({
      host,
      canvas,
      theme: "dark",
      reduced: false,
      hidden: false,
      width: 1280,
      height: 720,
      dpr: 1,
      quality: FULL_QUALITY,
      onStateChange: (s) => states.push(s),
      onFatalFallback,
    });

    expect(posted.length).toBe(1);
    vi.advanceTimersByTime(600);
    expect(terminated).toHaveBeenCalledTimes(1);
    expect(onFatalFallback).toHaveBeenCalledTimes(1);
    expect(states).toContain("fallback");
    session.dispose();
  });

  it("MainThreadWebGLStrategy 在创建上下文失败时触发 onFatalFallback", () => {
    const onFatalFallback = vi.fn();
    const states: string[] = [];
    const strategy = new MainThreadWebGLStrategy({ createRenderer: () => null });
    const session = strategy.mount({
      host: document.createElement("div"),
      canvas: document.createElement("canvas"),
      theme: "dark",
      reduced: false,
      hidden: false,
      width: 800,
      height: 600,
      dpr: 1,
      quality: FULL_QUALITY,
      onStateChange: (s) => states.push(s),
      onFatalFallback,
    });
    expect(states).toEqual(["fallback"]);
    expect(onFatalFallback).toHaveBeenCalledTimes(1);
    session.dispose();
  });

  it("CssSilkAuroraStrategy 同步运行/静态/暂停状态并在卸载时清理 dataset", () => {
    const host = document.createElement("div");
    const states: string[] = [];
    const strategy = new CssSilkAuroraStrategy();
    const session = strategy.mount({
      host,
      canvas: document.createElement("canvas"),
      theme: "dark",
      reduced: false,
      hidden: false,
      width: 800,
      height: 600,
      dpr: 1,
      quality: FULL_QUALITY,
      onStateChange: (s) => states.push(s),
    });

    expect(host.dataset.cssSilk).toBe("active");
    expect(states.at(-1)).toBe("running");

    session.setReducedMotion(true);
    expect(states.at(-1)).toBe("static");

    session.setVisibility(true);
    expect(states.at(-1)).toBe("paused");

    session.dispose();
    expect(host.dataset.cssSilk).toBeUndefined();
  });
});

describe("RenderRegistry 轻量 DI 与 AuroraShaderStage 消费边界", () => {
  it("AuroraShaderStage 仅消费 DI 绑定的唯一策略并在致命回落时切换至下一级策略", () => {
    const probe = new RenderCapabilityProbe();
    probe.reset(
      deriveRenderCapability({
        mainThreadWebGL: true,
        offscreenTransfer: true,
        cspAllowsWorker: true,
        workerWebGL: true,
        supportsBackdropBlur: true,
      }),
    );

    const mountSpy = vi.fn<(opts: AuroraRenderMountOptions) => AuroraRendererSession>();
    let capturedFallback: (() => void) | undefined;

    const customWorkerStrategy: AuroraRenderStrategy = {
      id: "worker-webgl",
      label: "Custom Worker",
      mount(opts) {
        mountSpy(opts);
        capturedFallback = opts.onFatalFallback;
        opts.onStateChange("running");
        return {
          strategyId: "worker-webgl",
          resize: vi.fn(),
          setTheme: vi.fn(),
          setVisibility: vi.fn(),
          setReducedMotion: vi.fn(),
          setQuality: vi.fn(),
          dispose: vi.fn(),
        };
      },
    };

    const customMainStrategy: AuroraRenderStrategy = {
      id: "main-webgl",
      label: "Custom Main",
      mount(opts) {
        opts.onStateChange("running");
        return {
          strategyId: "main-webgl",
          resize: vi.fn(),
          setTheme: vi.fn(),
          setVisibility: vi.fn(),
          setReducedMotion: vi.fn(),
          setQuality: vi.fn(),
          dispose: vi.fn(),
        };
      },
    };

    const registry = new RenderRegistry({
      probe,
      strategies: [customWorkerStrategy, customMainStrategy, new CssSilkAuroraStrategy()],
    });

    const { container } = render(<AuroraShaderStage registry={registry} />);
    const stage = container.querySelector('[data-part="aurora-shader"]');
    expect(mountSpy).toHaveBeenCalledTimes(1);
    expect(stage?.getAttribute("data-render-strategy")).toBe("worker-webgl");
    expect(stage?.getAttribute("data-render-state")).toBe("running");

    // 模拟 Worker 运行期致命回落 -> 自动切换至 main-webgl
    act(() => {
      capturedFallback?.();
    });
    expect(stage?.getAttribute("data-render-strategy")).toBe("main-webgl");
  });

  it("Tier 0 降级时强制走 css-silk 策略", () => {
    document.documentElement.dataset.materialTier = "0";
    const probe = new RenderCapabilityProbe();
    probe.reset(
      deriveRenderCapability({
        mainThreadWebGL: true,
        offscreenTransfer: true,
        cspAllowsWorker: true,
        workerWebGL: true,
        supportsBackdropBlur: true,
      }),
    );
    const registry = new RenderRegistry({ probe });
    const { container } = render(<AuroraShaderStage registry={registry} />);
    const stage = container.querySelector('[data-part="aurora-shader"]');
    expect(stage?.getAttribute("data-render-strategy")).toBe("css-silk");
  });
});
