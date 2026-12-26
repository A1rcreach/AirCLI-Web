import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  clearStageThemeCommitters,
  commitStageTheme,
  computeTransitionGeometry,
  registerStageThemeCommitter,
  registerStageTransitionFreeze,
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
    document.documentElement.dataset.theme = "dark";
    document.documentElement.style.setProperty("--color-bg-page", "#050711");
    const orchestrator = new ThemeTransitionOrchestrator({
      getViewport: () => ({ width: 1440, height: 900 }),
    });
    const mockVt = createMockViewTransition();
    const callOrder: string[] = [];

    const rootStyleAtStart: Record<string, string> = {};
    const startVT = vi.fn((cb: () => void) => {
      callOrder.push("startViewTransition");
      // 记录 startViewTransition 被调用瞬间 :root 上的过渡令牌：必须在此刻已全部就绪
      const style = document.documentElement.style;
      for (const name of [
        "--ac-theme-tx",
        "--ac-theme-ty",
        "--ac-theme-radius",
        "--ac-theme-duration",
        "--ac-theme-from-bg",
      ]) {
        rootStyleAtStart[name] = style.getPropertyValue(name);
      }
      rootStyleAtStart["data-theme-transition"] =
        document.documentElement.dataset.themeTransition ?? "";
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
    expect(document.documentElement.dataset.theme).toBe("dark");

    prepareGate.resolve(undefined);
    await waitFor(() => expect(startVT).toHaveBeenCalledOnce());

    expect(callOrder).toEqual(["prepare:start", "prepare:done", "startViewTransition", "commit"]);
    expect(document.documentElement.dataset.themeTransition).toBe("view-transition");
    expect(document.documentElement.style.getPropertyValue("--ac-theme-tx")).toBe("1320px");
    expect(document.documentElement.style.getPropertyValue("--ac-theme-ty")).toBe("36px");
    // silkLayer 延后至 vt.ready 之后挂载，快照截取期间为 null
    expect(document.querySelector('[data-theme-transition-layer="view-transition"]')).toBeNull();

    // CSS 驱动契约：几何令牌、时长、旧主题底色与通道标记在 startViewTransition 之前已写入 :root
    expect(rootStyleAtStart).toMatchObject({
      "--ac-theme-tx": "1320px",
      "--ac-theme-ty": "36px",
      "--ac-theme-duration": "320ms",
      "data-theme-transition": "view-transition",
    });
    expect(rootStyleAtStart["--ac-theme-radius"]).toMatch(/^\d+px$/);
    expect(["#050711", "var(--color-bg-page)"]).toContain(rootStyleAtStart["--ac-theme-from-bg"]);

    mockVt.ready.resolve(undefined);
    await Promise.resolve();
    await Promise.resolve();
    // 全程零活体 DOM 过渡层注入（避免 ::view-transition-new(root) 逐帧重光栅化）
    expect(document.querySelector('[data-theme-transition-layer="view-transition"]')).toBeNull();
    // 在 vt.ready 微任务中以显式像素 WAAPI 驱动 ::view-transition-new(root) 径向揭幕
    const vtCall = animateSpy.mock.calls.find(
      ([, opts]) => opts?.pseudoElement === "::view-transition-new(root)",
    );
    expect(vtCall).toBeDefined();
    expect(vtCall?.[0]).toEqual({
      clipPath: [
        "circle(0px at 1320px 36px)",
        expect.stringMatching(/^circle\(\d+px at 1320px 36px\)$/),
      ],
    });

    mockVt.finished.resolve(undefined);
    const result = await pending;

    expect(result.status).toBe("completed");
    expect(result.channel).toBe("view-transition");
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
    expect(document.documentElement.style.getPropertyValue("--ac-theme-tx")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--ac-theme-from-bg")).toBe("");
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

  it("View Transition 进行中被中断（skipTransition）后彻底清理过渡标记、令牌与光带层", async () => {
    const orchestrator = new ThemeTransitionOrchestrator();
    const mockVt = createMockViewTransition();
    (document as DocumentWithViewTransition).startViewTransition = vi.fn((cb: () => void) => {
      cb();
      mockVt.updateCallbackDone.resolve(undefined);
      return mockVt.vt;
    });

    const pending = orchestrator.transition(
      {
        fromTheme: "light",
        toTheme: "dark",
        durationMs: 300,
        commit: () => {
          document.documentElement.dataset.theme = "dark";
        },
      },
      { reducedMotion: false, auroraSuspended: false, capability: { maxMaterialTier: 2 } },
    );
    await waitFor(() =>
      expect(document.documentElement.dataset.themeTransition).toBe("view-transition"),
    );
    expect(document.documentElement.style.getPropertyValue("--ac-theme-from-bg")).not.toBe("");

    mockVt.ready.resolve(undefined);
    orchestrator.cancelActive();

    const result = await pending;
    expect(mockVt.skipTransition).toHaveBeenCalledOnce();
    expect(result.status).toBe("aborted");
    expect(document.documentElement.dataset.themeTransition).toBeUndefined();
    for (const name of [
      "--ac-theme-tx",
      "--ac-theme-ty",
      "--ac-theme-radius",
      "--ac-theme-duration",
      "--ac-theme-from-bg",
    ]) {
      expect(document.documentElement.style.getPropertyValue(name)).toBe("");
    }
    expect(document.querySelector("[data-theme-transition-layer]")).toBeNull();
  });

  it("motion.css 锁定 ::view-transition-new(root) 第 0 帧为 0px、冻结活体子元素过渡并在过渡期绕过重型 SVG 置换滤镜", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const motionCss = readFileSync(join(process.cwd(), "src/styles/motion.css"), "utf8");
    const darkOptCss = readFileSync(join(process.cwd(), "src/styles/dark-optical.css"), "utf8");
    const glassPackCss = readFileSync(join(process.cwd(), "src/theme/packs/glass/glass-pack.css"), "utf8");

    const newRule = motionCss.match(
      /:root\[data-theme-transition="view-transition"\]::view-transition-new\(root\)\s*\{([^}]*)\}/,
    );
    expect(newRule).not.toBeNull();
    expect(newRule?.[1]).toMatch(/clip-path:\s*circle\(0px/);
    expect(newRule?.[1]).toMatch(/animation:\s*none\s*;/);

    expect(motionCss).toMatch(
      /:root\[data-theme-transition="view-transition"\] \*,[\s\S]*?transition:\s*none !important;[\s\S]*?animation-play-state:\s*paused !important;/,
    );
    expect(motionCss).toMatch(
      /:root\[data-theme-transition="view-transition"\]::view-transition\s*\{\s*background:\s*var\(--ac-theme-from-bg/,
    );
    expect(darkOptCss).toContain(':not([data-theme-transition="view-transition"]) [data-host-card]');
    expect(glassPackCss).toContain('[data-surface-mode="refractive"][data-material-tier="2"][data-theme-transition="view-transition"]');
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
      document.documentElement.dataset.theme = "glass";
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
        toTheme: "glass",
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
    expect(document.documentElement.dataset.theme).toBe("glass");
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

    expect(screen.getByTestId("state").textContent).toBe("dark|2|ready");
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

describe("Theme Commit Barrier 与零闪烁切换时序", () => {
  it("ViewTransition 全程零活体过渡层注入，且对称冻结与恢复后台 WebGL 舞台循环（含中断兜底）", async () => {
    const mockVt = createMockViewTransition();
    let layerCountDuringSnapshot = -1;
    let commitAwaited = false;

    (document as DocumentWithViewTransition).startViewTransition = vi.fn(
      (cb: () => void | Promise<void>) => {
        layerCountDuringSnapshot = document.querySelectorAll("[data-theme-transition-layer]").length;
        void Promise.resolve(cb()).then(() => {
          commitAwaited = true;
          mockVt.updateCallbackDone.resolve(undefined);
        });
        return mockVt.vt;
      },
    );

    const orchestrator = new ThemeTransitionOrchestrator();
    const run = orchestrator.transition(
      {
        fromTheme: "dark",
        toTheme: "light",
        durationMs: 15,
        commit: async () => {
          document.documentElement.dataset.theme = "light";
          await Promise.resolve();
        },
      },
      { reducedMotion: false, auroraSuspended: false, capability: { maxMaterialTier: 2 } },
    );

    await mockVt.updateCallbackDone.promise;
    expect(commitAwaited).toBe(true);
    expect(layerCountDuringSnapshot).toBe(0);
    // vt.ready 尚未 resolve 前，silkLayer 仍未挂载
    expect(document.querySelectorAll("[data-theme-transition-layer]")).toHaveLength(0);

    mockVt.ready.resolve(undefined);
    await Promise.resolve();
    await Promise.resolve();
    mockVt.finished.resolve(undefined);

    const res = await run;
    expect(res.status).toBe("completed");
    expect(document.querySelectorAll("[data-theme-transition-layer]")).toHaveLength(0);
  });

  it("ViewTransition 开始时冻结后台舞台循环，完成或中断时均对称恢复（零永久暂停泄漏）", async () => {
    clearStageThemeCommitters();
    const freezeLog: boolean[] = [];
    const unregister = registerStageTransitionFreeze((frozen) => {
      freezeLog.push(frozen);
    });

    try {
      const mockVt = createMockViewTransition();
      (document as DocumentWithViewTransition).startViewTransition = vi.fn((cb: () => void) => {
        cb();
        mockVt.updateCallbackDone.resolve(undefined);
        return mockVt.vt;
      });

      const orchestrator = new ThemeTransitionOrchestrator();
      const pending = orchestrator.transition(
        {
          fromTheme: "dark",
          toTheme: "glass",
          durationMs: 20,
          commit: () => {
            document.documentElement.dataset.theme = "glass";
          },
        },
        { reducedMotion: false, auroraSuspended: false, capability: { maxMaterialTier: 2 } },
      );

      await waitFor(() => expect(freezeLog).toEqual([true]));
      orchestrator.cancelActive();
      const res = await pending;
      expect(res.status).toBe("aborted");
      expect(freezeLog).toEqual([true, false]);
    } finally {
      unregister();
      clearStageThemeCommitters();
    }
  });

  it("commitStageTheme 同步通知活跃舞台，异步 Worker ack 支持 32ms 硬超时兜底绝不冻结", async () => {
    clearStageThemeCommitters();
    const order: string[] = [];
    const unregisterSync = registerStageThemeCommitter((next) => {
      order.push(`sync:${next}`);
    });
    const unregisterSlow = registerStageThemeCommitter(
      () => new Promise<void>(() => undefined),
    );

    try {
      const start = performance.now();
      await commitStageTheme("glass", 20);
      const elapsed = performance.now() - start;
      expect(order).toEqual(["sync:glass"]);
      expect(elapsed).toBeLessThan(200);
    } finally {
      unregisterSync();
      unregisterSlow();
      clearStageThemeCommitters();
    }
  });

  it("快速连切时旧 ViewTransition 迟到的 finally 不误清新切换的根属性与舞台冻结态", async () => {
    clearStageThemeCommitters();
    const freezeLog: boolean[] = [];
    const unregister = registerStageTransitionFreeze((frozen) => {
      freezeLog.push(frozen);
    });

    let finishFirst!: () => void;
    let finishSecond!: () => void;
    let callIdx = 0;

    const fakeDoc = Object.assign(document, {
      startViewTransition: (cb: () => Promise<void> | void) => {
        callIdx += 1;
        const idx = callIdx;
        const updateCallbackDone = Promise.resolve(cb());
        const finished = new Promise<void>((resolve) => {
          if (idx === 1) finishFirst = resolve;
          else finishSecond = resolve;
        });
        return {
          ready: updateCallbackDone,
          updateCallbackDone,
          finished,
          skipTransition: () => {
            // 模拟浏览器在微任务后才 settle 旧 transition 的 finished
            if (idx === 1) queueMicrotask(() => finishFirst());
          },
        };
      },
    });

    try {
      const orchestrator = new ThemeTransitionOrchestrator({
        document: fakeDoc,
        getViewport: () => ({ width: 1280, height: 800 }),
      });

      const first = orchestrator.transition(
        {
          fromTheme: "dark",
          toTheme: "glass",
          origin: { x: 100, y: 100 },
          durationMs: 200,
          commit: () => {
            document.documentElement.dataset.theme = "glass";
          },
        },
        { reducedMotion: false, auroraSuspended: false, capability: { maxMaterialTier: 2 } },
      );

      await waitFor(() => expect(document.documentElement.dataset.themeTransition).toBe("view-transition"));

      // 立即发起第二次切换（打断第一次），并让第一次的 finished 微任务在第二次开始后才 settle
      const second = orchestrator.transition(
        {
          fromTheme: "glass",
          toTheme: "light",
          origin: { x: 900, y: 60 },
          durationMs: 200,
          commit: () => {
            document.documentElement.dataset.theme = "light";
          },
        },
        { reducedMotion: false, auroraSuspended: false, capability: { maxMaterialTier: 2 } },
      );

      await first;
      // 第一次切换的 finally 已执行完毕，第二次切换仍在进行中：根属性与舞台冻结态必须保持激活
      expect(document.documentElement.dataset.themeTransition).toBe("view-transition");
      expect(document.documentElement.style.getPropertyValue("--ac-theme-tx")).toBe("900px");
      expect(freezeLog[freezeLog.length - 1]).toBe(true);

      finishSecond();
      const secondRes = await second;
      expect(secondRes.status).toBe("completed");
      expect(document.documentElement.dataset.themeTransition).toBeUndefined();
      expect(freezeLog[freezeLog.length - 1]).toBe(false);
    } finally {
      delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
      unregister();
      clearStageThemeCommitters();
    }
  });
});
