import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  computeTransitionGeometry,
  extractOriginFromEvent,
  resolveThemeTransitionChannel,
  ThemeTransitionOrchestrator,
  type DocumentWithViewTransition,
  type ViewTransitionLike,
} from "./index";
import { SettingsProvider } from "../../settings";
import { createTestSettingSource } from "../../settings/testing";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { useTheme } from "../../theme/theme-context";
import { getThemeManifest, getThemePlugin, type ThemeName, type ThemePlugin, type ThemeRuntimeBundle } from "../../theme/theme";
import { deriveRenderCapability } from "../render";

interface Deferred<T> {
  readonly promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createMockViewTransition() {
  const ready = createDeferred<undefined>();
  const finished = createDeferred<undefined>();
  const updateCallbackDone = createDeferred<undefined>();
  const skipTransition = vi.fn(() => {
    ready.reject(new DOMException("Transition skipped", "AbortError"));
    finished.resolve(undefined);
  });

  const vt: ViewTransitionLike = {
    ready: ready.promise,
    finished: finished.promise,
    updateCallbackDone: updateCallbackDone.promise,
    skipTransition,
  };

  return { vt, ready, finished, updateCallbackDone, skipTransition };
}

afterEach(() => {
  vi.restoreAllMocks();
  const root = document.documentElement;
  delete root.dataset.theme;
  delete root.dataset.motion;
  delete root.dataset.auroraSuspended;
  delete root.dataset.themeTransition;
  root.style.cssText = "";
  for (const el of document.querySelectorAll("[data-theme-transition-layer]")) {
    el.remove();
  }
  delete (document as DocumentWithViewTransition).startViewTransition;
});

describe("ThemeTransitionOrchestrator 策略决策与几何预计算", () => {
  it("按能力探测、性能降级态、减弱动效与 View Transitions 支持度准确选择分层通道", () => {
    expect(
      resolveThemeTransitionChannel({
        reducedMotion: true,
        auroraSuspended: false,
        capability: { maxMaterialTier: 2 },
        supportsViewTransition: true,
      }),
    ).toBe("instant");

    expect(
      resolveThemeTransitionChannel({
        reducedMotion: false,
        auroraSuspended: true,
        capability: { maxMaterialTier: 2 },
        supportsViewTransition: true,
      }),
    ).toBe("instant");

    expect(
      resolveThemeTransitionChannel({
        reducedMotion: false,
        auroraSuspended: false,
        capability: { maxMaterialTier: 0 },
        supportsViewTransition: true,
      }),
    ).toBe("instant");

    expect(
      resolveThemeTransitionChannel({
        reducedMotion: false,
        auroraSuspended: false,
        capability: { maxMaterialTier: 2 },
        materialTierCeiling: 0,
        supportsViewTransition: true,
      }),
    ).toBe("instant");

    expect(
      resolveThemeTransitionChannel({
        reducedMotion: false,
        auroraSuspended: false,
        capability: { maxMaterialTier: 2 },
        supportsViewTransition: true,
      }),
    ).toBe("view-transition");

    expect(
      resolveThemeTransitionChannel({
        reducedMotion: false,
        auroraSuspended: false,
        capability: { maxMaterialTier: 1 },
        supportsViewTransition: false,
      }),
    ).toBe("silk-fallback");
  });

  it("有点击坐标时从触发点展开；无坐标时默认右上→左下对角线（135°）", () => {
    const fromPoint = computeTransitionGeometry({ x: 1200, y: 40 }, { width: 1440, height: 900 });
    expect(fromPoint.fromDiagonal).toBe(false);
    expect(fromPoint.originX).toBe(1200);
    expect(fromPoint.originY).toBe(40);
    expect(fromPoint.maxRadiusPx).toBe(Math.ceil(Math.hypot(1200, 860)));

    const diagonal = computeTransitionGeometry(null, { width: 1440, height: 900 });
    expect(diagonal.fromDiagonal).toBe(true);
    expect(diagonal.originX).toBe(1440);
    expect(diagonal.originY).toBe(0);
    expect(diagonal.angleDeg).toBe(135);
    expect(diagonal.maxRadiusPx).toBe(Math.ceil(Math.hypot(1440, 900)));
  });

  it("extractOriginFromEvent 支持鼠标坐标并在键盘触发（0,0）时回落到元素中心点", () => {
    expect(extractOriginFromEvent({ clientX: 320, clientY: 88 })).toEqual({ x: 320, y: 88 });

    const btn = document.createElement("button");
    vi.spyOn(btn, "getBoundingClientRect").mockReturnValue({
      left: 100,
      top: 40,
      width: 80,
      height: 32,
      right: 180,
      bottom: 72,
      x: 100,
      y: 40,
      toJSON: () => ({}),
    });
    expect(extractOriginFromEvent({ clientX: 0, clientY: 0, currentTarget: btn })).toEqual({
      x: 140,
      y: 56,
    });
  });
});

describe("ThemeTransitionOrchestrator 三通道执行与并发安全", () => {
  it("prefers-reduced-motion / Tier 0 走 instant 瞬时原子切换，零 DOM 过渡层", async () => {
    const orchestrator = new ThemeTransitionOrchestrator();
    const startVT = vi.fn();
    (document as DocumentWithViewTransition).startViewTransition = startVT;

    const commit = vi.fn(() => {
      document.documentElement.dataset.theme = "light";
    });

    const result = await orchestrator.transition(
      { fromTheme: "dark", toTheme: "light", commit },
      { reducedMotion: true, capability: { maxMaterialTier: 2 } },
    );

    expect(result.status).toBe("completed");
    expect(result.channel).toBe("instant");
    expect(commit).toHaveBeenCalledOnce();
    expect(startVT).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.querySelector("[data-theme-transition-layer]")).toBeNull();
  });

  it("View Transitions API 通道按 prepare → startViewTransition → ready → finished 完整执行并在结束时彻底清理", async () => {
    const orchestrator = new ThemeTransitionOrchestrator({
      getViewport: () => ({ width: 1440, height: 900 }),
    });
    const mockVt = createMockViewTransition();
    const callOrder: string[] = [];

    const startVT = vi.fn((cb: () => void) => {
      callOrder.push("startViewTransition");
      cb();
      mockVt.updateCallbackDone.resolve(undefined);
      return mockVt.vt;
    });
    (document as DocumentWithViewTransition).startViewTransition = startVT;

    const animateSpy = vi.fn<(kf: Keyframe[] | PropertyIndexedKeyframes, opts?: KeyframeAnimationOptions) => { finished: Promise<void>; cancel: ReturnType<typeof vi.fn> }>(() => ({
      finished: Promise.resolve(),
      cancel: vi.fn(),
    }));
    Object.defineProperty(document.documentElement, "animate", {
      configurable: true,
      value: animateSpy,
    });

    const prepareGate = createDeferred<undefined>();
    const pending = orchestrator.transition(
      {
        fromTheme: "dark",
        toTheme: "light",
        origin: { x: 1320, y: 36 },
        durationMs: 320,
        prepare: async () => {
          callOrder.push("prepare:start");
          await prepareGate.promise;
          callOrder.push("prepare:done");
        },
        commit: () => {
          callOrder.push("commit");
          document.documentElement.dataset.theme = "light";
        },
      },
      { reducedMotion: false, auroraSuspended: false, capability: { maxMaterialTier: 2 } },
    );

    // prepare 尚未就绪前绝不能提前触发 startViewTransition 或修改主题
    expect(startVT).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.theme).toBeUndefined();

    prepareGate.resolve(undefined);
    await waitFor(() => expect(startVT).toHaveBeenCalledOnce());

    expect(callOrder).toEqual(["prepare:start", "prepare:done", "startViewTransition", "commit"]);
    expect(document.documentElement.dataset.themeTransition).toBe("view-transition");
    expect(document.documentElement.style.getPropertyValue("--ac-theme-tx")).toBe("1320px");
    expect(document.documentElement.style.getPropertyValue("--ac-theme-ty")).toBe("36px");
    expect(document.querySelector('[data-theme-transition-layer="view-transition"]')).not.toBeNull();

    mockVt.ready.resolve(undefined);
    await waitFor(() => expect(animateSpy).toHaveBeenCalledOnce());
    expect(animateSpy.mock.calls[0]?.[1]).toMatchObject({
      pseudoElement: "::view-transition-new(root)",
      duration: 320,
    });

    mockVt.finished.resolve(undefined);
    const result = await pending;

    expect(result.status).toBe("completed");
    expect(result.channel).toBe("view-transition");
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
    expect(document.documentElement.style.getPropertyValue("--ac-theme-tx")).toBe("");
    expect(document.querySelector("[data-theme-transition-layer]")).toBeNull();
  });

  it("无 View Transitions API 时走 silk-fallback 极光丝绸通道，提交无闪烁且结束后零 DOM 残留", async () => {
    const orchestrator = new ThemeTransitionOrchestrator();
    document.documentElement.dataset.theme = "dark";
    document.documentElement.style.setProperty("--color-bg-page", "#050711");

    let layerMountedBeforeCommit = false;
    const result = await orchestrator.transition(
      {
        fromTheme: "dark",
        toTheme: "light",
        durationMs: 10,
        commit: () => {
          layerMountedBeforeCommit =
            document.querySelector('[data-theme-transition-layer="silk-fallback"]') !== null;
          document.documentElement.dataset.theme = "light";
        },
      },
      {
        reducedMotion: false,
        auroraSuspended: false,
        capability: { maxMaterialTier: 1 },
        supportsViewTransition: false,
      },
    );

    expect(layerMountedBeforeCommit).toBe(true);
    expect(result.status).toBe("completed");
    expect(result.channel).toBe("silk-fallback");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
    expect(document.querySelector("[data-theme-transition-layer]")).toBeNull();
  });

  it("快速连续切换主题时立即中断上一个在途过渡（skipTransition + 丢弃过期 commit），零残影与竞态", async () => {
    const orchestrator = new ThemeTransitionOrchestrator();
    const firstVt = createMockViewTransition();
    const secondVt = createMockViewTransition();
    const queue = [firstVt, secondVt];

    (document as DocumentWithViewTransition).startViewTransition = vi.fn((cb: () => void) => {
      const current = queue.shift();
      if (!current) throw new Error("unexpected startViewTransition call");
      cb();
      current.updateCallbackDone.resolve(undefined);
      return current.vt;
    });

    const slowPrepare = createDeferred<undefined>();
    const staleCommit = vi.fn();
    const latestCommit = vi.fn(() => {
      document.documentElement.dataset.theme = "violet";
    });

    // 1. 第一次切换仍在 prepare 门控阶段就被第二次切换打断
    const firstRun = orchestrator.transition(
      {
        fromTheme: "dark",
        toTheme: "glass",
        prepare: () => slowPrepare.promise,
        commit: staleCommit,
      },
      { reducedMotion: false, auroraSuspended: false, capability: { maxMaterialTier: 2 } },
    );

    const secondRun = orchestrator.transition(
      {
        fromTheme: "dark",
        toTheme: "light",
        durationMs: 15,
        commit: () => {
          document.documentElement.dataset.theme = "light";
        },
      },
      { reducedMotion: false, auroraSuspended: false, capability: { maxMaterialTier: 2 } },
    );

    // 释放过期的 prepare：绝不能再执行 staleCommit
    slowPrepare.resolve(undefined);
    const firstResult = await firstRun;
    expect(firstResult.status).toBe("aborted");
    expect(staleCommit).not.toHaveBeenCalled();

    // 2. 第二次切换正在 View Transition 进行中，第三次切换立刻打断它
    const thirdRun = orchestrator.transition(
      {
        fromTheme: "light",
        toTheme: "violet",
        durationMs: 15,
        commit: latestCommit,
      },
      { reducedMotion: false, auroraSuspended: false, capability: { maxMaterialTier: 2 } },
    );

    expect(firstVt.skipTransition).toHaveBeenCalledOnce();
    secondVt.ready.resolve(undefined);
    secondVt.finished.resolve(undefined);

    const [secondResult, thirdResult] = await Promise.all([secondRun, thirdRun]);
    expect(secondResult.status).toBe("aborted");
    expect(thirdResult.status).toBe("completed");
    expect(latestCommit).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset.theme).toBe("violet");
    expect(document.querySelector("[data-theme-transition-layer]")).toBeNull();
  });
});

describe("ThemeProvider 集成：glass 懒加载包就绪门控零 FOUC", () => {
  it("从 dark 切往 glass 时先等待 glass 懒包就绪再启动 View Transition 并同步提交，零 FOUC", async () => {
    const user = userEvent.setup();
    const glassDeferred = createDeferred<ThemeRuntimeBundle>();
    const loadGlass = vi.fn(() => glassDeferred.promise);
    const mockVt = createMockViewTransition();
    const startVT = vi.fn((cb: () => void) => {
      cb();
      mockVt.updateCallbackDone.resolve(undefined);
      return mockVt.vt;
    });
    (document as DocumentWithViewTransition).startViewTransition = startVT;

    const glassPlugin: ThemePlugin = {
      manifest: getThemeManifest("glass"),
      loadRuntime: loadGlass,
    };
    const resolvePlugin = (id: ThemeName): ThemePlugin =>
      id === "glass" ? glassPlugin : getThemePlugin(id);

    const orchestrator = new ThemeTransitionOrchestrator();

    function SwitcherHarness() {
      const { theme, materialTier, runtime, setTheme } = useTheme();
      return createElement(
        "div",
        null,
        createElement(
          "output",
          { "data-testid": "state" },
          `${theme}|${materialTier}|${runtime ? "ready" : "none"}`,
        ),
        createElement(
          "button",
          {
            type: "button",
            onClick: () => setTheme("glass", { origin: { x: 400, y: 80 } }),
          },
          "切换到玻璃",
        ),
      );
    }

    const source = createTestSettingSource({ values: { "ui.theme": "dark" } });
    const tier2Cap = deriveRenderCapability({
      mainThreadWebGL: true,
      offscreenTransfer: true,
      cspAllowsWorker: true,
      workerWebGL: true,
      supportsBackdropBlur: true,
    });
    render(
      <SettingsProvider source={source} hints={[]}>
        <ThemeProvider
          resolvePlugin={resolvePlugin}
          transitionOrchestrator={orchestrator}
          renderCapability={tier2Cap}
        >
          <SwitcherHarness />
        </ThemeProvider>
      </SettingsProvider>,
    );

    expect(screen.getByTestId("state").textContent).toBe("dark|1|none");
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.click(screen.getByRole("button", { name: "切换到玻璃" }));

    // glass 懒包尚未返回前：不能提前切 data-theme，也不能提前 startViewTransition
    expect(loadGlass).toHaveBeenCalledOnce();
    expect(startVT).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.theme).toBe("dark");

    // 懒包就绪后：才启动 View Transition 并单次原子提交，且首帧即达 Tier 2 + runtime ready（零 FOUC）
    await act(async () => {
      glassDeferred.resolve({
        probeMaterialTier: () => 2,
      });
      await glassDeferred.promise;
    });

    await waitFor(() => expect(startVT).toHaveBeenCalledOnce());
    expect(document.documentElement.dataset.theme).toBe("glass");
    await waitFor(() => {
      expect(screen.getByTestId("state").textContent).toBe("glass|2|ready");
    });

    mockVt.ready.resolve(undefined);
    mockVt.finished.resolve(undefined);
    await waitFor(() => {
      expect(document.querySelector("[data-theme-transition-layer]")).toBeNull();
    });
  });
});
