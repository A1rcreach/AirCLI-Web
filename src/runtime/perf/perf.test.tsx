import { afterEach, describe, expect, it, vi } from "vitest";
import { StrictMode } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProviders } from "../../testing/render-with-providers";
import { PerformanceSettingsPanel } from "../../modules/settings-ui/PerformanceSettingsPanel";
import {
  applyRenderQualityAttributes,
  clearRenderQualityAttributes,
  DEFAULT_PERF_PREFS,
  exportPerfSnapshot,
  loadPerfPrefs,
  loadPersistedPerfSnapshot,
  PERF_PREFS_STORAGE_KEY,
  PERF_SNAPSHOT_STORAGE_KEY,
  QualityMonitorRunner,
  QualityRegulator,
  PerfTelemetryCollector,
  persistPerfSnapshot,
  resetPerfPrefsCache,
  savePerfPrefs,
  updatePerfPrefs,
} from "./";
import { PerfProvider } from "./PerfProvider";
import { useHydrationSnapshot } from "./perf-context";

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size;
    },
  };
}

afterEach(() => {
  localStorage.removeItem(PERF_PREFS_STORAGE_KEY);
  localStorage.removeItem(PERF_SNAPSHOT_STORAGE_KEY);
  resetPerfPrefsCache(localStorage);
  clearRenderQualityAttributes();
});

describe("性能模块本机偏好（prefs）", () => {
  it("默认关闭 HUD、开启自适应降级、材质封顶为自动，且仅持久化至 localStorage", () => {
    const store = memoryStorage();
    expect(loadPerfPrefs(store)).toEqual(DEFAULT_PERF_PREFS);

    savePerfPrefs(
      {
        hudEnabled: true,
        autoDowngrade: false,
        manualTierOverride: 1,
        hudPlacement: { kind: "corner", corner: "top-left" },
        hudMinimized: true,
      },
      store,
    );
    expect(loadPerfPrefs(store)).toEqual({
      hudEnabled: true,
      autoDowngrade: false,
      manualTierOverride: 1,
      hudPlacement: { kind: "corner", corner: "top-left" },
      hudMinimized: true,
    });

    // edge / free 三态归一化比例锚点均正常读写
    savePerfPrefs(
      {
        hudEnabled: true,
        autoDowngrade: true,
        manualTierOverride: null,
        hudPlacement: { kind: "edge", edge: "right", ratio: 0.5 },
        hudMinimized: false,
      },
      store,
    );
    expect(loadPerfPrefs(store).hudPlacement).toEqual({ kind: "edge", edge: "right", ratio: 0.5 });

    savePerfPrefs(
      {
        hudEnabled: true,
        autoDowngrade: true,
        manualTierOverride: null,
        hudPlacement: { kind: "free", rx: 0.25, ry: 0.75 },
        hudMinimized: false,
      },
      store,
    );
    expect(loadPerfPrefs(store).hudPlacement).toEqual({ kind: "free", rx: 0.25, ry: 0.75 });

    // 非法 JSON 或非法档位值自动回落默认
    store.setItem(PERF_PREFS_STORAGE_KEY, '{"hudEnabled":true,"manualTierOverride":99}');
    expect(loadPerfPrefs(store)).toEqual({
      hudEnabled: true,
      autoDowngrade: true,
      manualTierOverride: null,
      hudPlacement: DEFAULT_PERF_PREFS.hudPlacement,
      hudMinimized: false,
    });

    // 不兼容旧格式（含 px 偏移与 flat corner）及越界比例，直接回落默认锚点
    store.setItem(PERF_PREFS_STORAGE_KEY, '{"hudPlacement":{"x":40,"y":80,"corner":"top-left"},"hudMinimized":"yes"}');
    expect(loadPerfPrefs(store)).toEqual(DEFAULT_PERF_PREFS);

    store.setItem(PERF_PREFS_STORAGE_KEY, '{"hudPlacement":{"kind":"edge","edge":"right","offset":240}}');
    expect(loadPerfPrefs(store)).toEqual(DEFAULT_PERF_PREFS);

    store.setItem(PERF_PREFS_STORAGE_KEY, '{"hudPlacement":{"kind":"edge","edge":"middle","ratio":0.5}}');
    expect(loadPerfPrefs(store)).toEqual(DEFAULT_PERF_PREFS);

    store.setItem(PERF_PREFS_STORAGE_KEY, '{"hudPlacement":{"kind":"free","rx":1.2,"ry":0.5}}');
    expect(loadPerfPrefs(store)).toEqual(DEFAULT_PERF_PREFS);
  });
});

const AFTER_GRACE_MS = 6000;

function feed(reg: QualityRegulator, fps: number, count: number, severeDropsInWindow = 0) {
  let last = reg.getState();
  for (let i = 0; i < count; i += 1) {
    last = reg.recordWindow({ fps, severeDropsInWindow, elapsedSinceStartMs: AFTER_GRACE_MS + i * 1000 }).state;
  }
  return last;
}

describe("三层解耦渲染质量治理（QualityRegulator）", () => {
  it("Layer 2 冷启动宽限期：启动后前 5 秒内的严重掉帧窗口完全不计入降档决策", () => {
    const reg = new QualityRegulator();
    for (let t = 1000; t < 5000; t += 1000) {
      expect(reg.recordWindow({ fps: 8, severeDropsInWindow: 30, elapsedSinceStartMs: t }).state.level).toBe("full");
    }
    // 宽限期结束后才开始累计承压窗口
    expect(feed(reg, 8, 2).level).toBe("full");
    expect(feed(reg, 8, 1).level).toBe("balanced");
  });

  it("Layer 2 滞回降档：连续 3 个承压窗口逐级 full -> balanced -> low，且最低档不再继续下降", () => {
    const reg = new QualityRegulator();
    expect(feed(reg, 22, 2).level).toBe("full");
    expect(feed(reg, 22, 1).level).toBe("balanced");
    expect(feed(reg, 22, 3).level).toBe("low");
    const lowest = feed(reg, 22, 10);
    expect(lowest.level).toBe("low");
    expect(lowest.shaderSuspended).toBe(false);
  });

  it("Layer 2 只缩放视觉复杂度：质量档位映射到分辨率倍率、细节与帧率上限，逐级递减", () => {
    const reg = new QualityRegulator();
    const full = reg.getState().profile;
    const balanced = feed(reg, 20, 3).profile;
    const low = feed(reg, 20, 3).profile;
    expect(full.renderScale).toBeGreaterThan(balanced.renderScale);
    expect(balanced.renderScale).toBeGreaterThan(low.renderScale);
    expect(full.detail).toBeGreaterThan(balanced.detail);
    expect(balanced.detail).toBeGreaterThan(low.detail);
    expect(low.maxFps).toBeLessThanOrEqual(balanced.maxFps);
  });

  it("Layer 2 滞回升档：降档阈值与恢复阈值分离，需连续 5 个健康窗口才升一档，中性区间不抖动", () => {
    const reg = new QualityRegulator();
    feed(reg, 20, 3);
    expect(reg.getState().level).toBe("balanced");
    // 中性区间（24–28fps）既不降也不升
    expect(feed(reg, 26, 10).level).toBe("balanced");
    expect(feed(reg, 45, 4).level).toBe("balanced");
    // 健康窗口被一个承压窗口打断后重新计数
    feed(reg, 20, 1);
    expect(feed(reg, 45, 4).level).toBe("balanced");
    expect(feed(reg, 45, 1).level).toBe("full");
  });

  it("省电 30fps 场景：稳定 30fps 不触发降档，更不会触发 Layer 3 挂起", () => {
    const reg = new QualityRegulator();
    const state = feed(reg, 30, 60);
    expect(state.level).toBe("full");
    expect(state.shaderSuspended).toBe(false);
  });

  it("Layer 3 硬下限：只有已处于最低质量档且连续跌破硬下限才挂起着色器", () => {
    const reg = new QualityRegulator();
    // 即使帧率极低，未降到 low 之前也只降画质不挂起
    feed(reg, 10, 3);
    expect(reg.getState().level).toBe("balanced");
    expect(reg.getState().shaderSuspended).toBe(false);
    feed(reg, 10, 3);
    expect(reg.getState().level).toBe("low");
    expect(reg.getState().shaderSuspended).toBe(false);
    // 最低档下仅承压（未跌破硬下限）不挂起
    expect(feed(reg, 22, 8).shaderSuspended).toBe(false);
    feed(reg, 12, 3);
    expect(reg.getState().shaderSuspended).toBe(false);
    const suspended = feed(reg, 12, 1);
    expect(suspended.shaderSuspended).toBe(true);
    expect(suspended.mode).toBe("suspended");
  });

  it("Layer 3 自动恢复：挂起后连续 5 秒性能恢复达标即重新挂载，并以 low 档恢复调节；中断则重新计时", () => {
    const reg = new QualityRegulator();
    feed(reg, 10, 6);
    feed(reg, 12, 4);
    expect(reg.getState().shaderSuspended).toBe(true);
    expect(feed(reg, 50, 4).shaderSuspended).toBe(true);
    // 恢复过程中出现一次未达标窗口，重新计时
    feed(reg, 15, 1);
    expect(feed(reg, 50, 4).shaderSuspended).toBe(true);
    const recovered = feed(reg, 50, 1);
    expect(recovered.shaderSuspended).toBe(false);
    expect(recovered.level).toBe("low");
    // 之后继续按滞回升档回到 full
    expect(feed(reg, 50, 5).level).toBe("balanced");
    expect(feed(reg, 50, 5).level).toBe("full");
  });

  it("根节点属性：data-render-quality 反映质量档位，data-aurora-suspended 仅在 Layer 3 挂起期间存在", () => {
    const reg = new QualityRegulator();
    const root = document.documentElement;
    feed(reg, 20, 3);
    applyRenderQualityAttributes(reg.getState());
    expect(root.dataset.renderQuality).toBe("balanced");
    expect(root.dataset.auroraSuspended).toBeUndefined();
    feed(reg, 10, 3);
    feed(reg, 12, 4);
    applyRenderQualityAttributes(reg.getState());
    expect(root.dataset.renderQuality).toBe("low");
    expect(root.dataset.auroraSuspended).toBe("true");
    clearRenderQualityAttributes();
    expect(root.dataset.renderQuality).toBeUndefined();
    expect(root.dataset.auroraSuspended).toBeUndefined();
  });

  it("reset 恢复 full 质量并解除挂起", () => {
    const reg = new QualityRegulator();
    feed(reg, 10, 6);
    feed(reg, 12, 4);
    const restored = reg.reset();
    expect(restored.changed).toBe(true);
    expect(restored.state.level).toBe("full");
    expect(restored.state.shaderSuspended).toBe(false);
    expect(restored.state.reduced).toBe(false);
  });
});

describe("轨 B 监测循环（QualityMonitorRunner）", () => {
  it("Layer 3 挂起后永不停表：持续监测并在连续 5 秒恢复后自动解除挂起；切后台暂停、回前台继续", () => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let nextId = 1;
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      const id = nextId++;
      callbacks.set(id, cb);
      return id;
    });
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      callbacks.delete(id);
    });

    let now = 0;
    const step = (dt: number) => {
      now += dt;
      const pending = [...callbacks.entries()];
      callbacks.clear();
      for (const [, cb] of pending) cb(now);
    };
    const runFor = (seconds: number, fps: number) => {
      const dt = 1000 / fps;
      for (let i = 0; i < Math.round(seconds * fps); i += 1) step(dt);
    };

    const reg = new QualityRegulator();
    const runner = new QualityMonitorRunner({ regulator: reg, onDecision: () => undefined, now: () => now });
    runner.setEnabled(true);
    expect(runner.isRunning()).toBe(true);

    runFor(5, 60); // 冷启动宽限期
    runFor(12, 10); // 持续严重卡顿：降到 low 后触发挂起
    expect(reg.getState().level).toBe("low");
    expect(reg.getState().shaderSuspended).toBe(true);
    expect(runner.isRunning()).toBe(true);

    // 切后台暂停，回前台继续
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(runner.isRunning()).toBe(false);
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(runner.isRunning()).toBe(true);

    runFor(6, 60);
    expect(reg.getState().shaderSuspended).toBe(false);

    runner.setEnabled(false);
    rafSpy.mockRestore();
    cancelSpy.mockRestore();
  });

  it("质量 full 且静止超过阈值后休眠 rAF；交互立即唤醒；承压/挂起期间不休眠", () => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let nextId = 1;
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      const id = nextId++;
      callbacks.set(id, cb);
      return id;
    });
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      callbacks.delete(id);
    });

    let now = 0;
    const step = (dt: number) => {
      now += dt;
      const pending = [...callbacks.entries()];
      callbacks.clear();
      for (const [, cb] of pending) cb(now);
    };
    const runFor = (seconds: number, fps: number) => {
      const dt = 1000 / fps;
      for (let i = 0; i < Math.round(seconds * fps); i += 1) step(dt);
    };

    const reg = new QualityRegulator();
    const runner = new QualityMonitorRunner({
      regulator: reg,
      onDecision: () => undefined,
      now: () => now,
      idleSleepMs: 2000,
      gracePeriodMs: 5000,
    });
    runner.setEnabled(true);
    expect(runner.isRunning()).toBe(true);

    runFor(5, 60); // 冷启动宽限期：即使已静止也不休眠
    expect(reg.getState().level).toBe("full");
    expect(runner.isDormant()).toBe(false);

    runFor(3, 60); // 宽限后静止超过阈值 → 休眠
    expect(runner.isDormant()).toBe(true);
    expect(runner.isRunning()).toBe(false);

    window.dispatchEvent(new Event("pointerdown"));
    expect(runner.isRunning()).toBe(true);

    // 独立路径：持续卡顿应完成挂起，且挂起后不因静止休眠
    runFor(12, 10);
    expect(reg.getState().shaderSuspended).toBe(true);
    expect(runner.isRunning()).toBe(true);
    runFor(3, 10);
    expect(runner.isRunning()).toBe(true);
    expect(runner.isDormant()).toBe(false);

    runner.setEnabled(false);
    rafSpy.mockRestore();
    cancelSpy.mockRestore();
  });
});

describe("轨 A：默认零开销门控观测采集器（PerfTelemetryCollector）", () => {
  it("默认关闭时零采样开销；开启后统计 p50/p95/p99 延迟、缓存命中率并支持 localStorage JSON 快照导出", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const collector = new PerfTelemetryCollector({ onChange: () => undefined });

    // 默认未激活，执行查询不会触发任何采集开销
    expect(collector.isActive()).toBe(false);
    await qc.fetchQuery({ queryKey: ["perf-before-active"], queryFn: async () => "ignored" });
    expect(collector.getQuerySnapshot().totalRequests).toBe(0);

    // 开启门控采集
    collector.setTelemetryActive(true, qc);
    expect(collector.isActive()).toBe(true);

    await qc.fetchQuery({
      queryKey: ["perf-test-ok"],
      queryFn: async () => "ok",
    });

    await expect(
      qc.fetchQuery({
        queryKey: ["perf-test-err"],
        queryFn: async () => {
          throw new Error("boom");
        },
      }),
    ).rejects.toThrow("boom");

    const snap = collector.buildSnapshot(
      {
        theme: "glass",
        surfaceMode: "refractive",
        materialTier: 2,
        capabilityMaxTier: 2,
        renderStrategy: "worker-webgl",
        capabilityReason: "worker-webgl-ready",
        ceiling: null,
        qualityLevel: "full",
        shaderSuspended: false,
        degraded: false,
        degradeReason: null,
      },
      DEFAULT_PERF_PREFS,
    );
    expect(snap.observerActive).toBe(true);
    expect(snap.queries.totalRequests).toBe(2);
    expect(snap.queries.successCount).toBe(1);
    expect(snap.queries.errorCount).toBe(1);
    expect(snap.queries.activeCount).toBe(0);
    expect(snap.queries.p50DurationMs).not.toBeNull();
    expect(snap.queries.p95DurationMs).not.toBeNull();
    expect(snap.queries.p99DurationMs).not.toBeNull();
    expect(snap.queries.cacheMisses).toBe(2);
    expect(snap.queries.cacheHitRate).toBe(0);

    // 导出并持久化 JSON 快照到 localStorage
    const store = memoryStorage();
    const json = persistPerfSnapshot(snap, store);
    expect(loadPersistedPerfSnapshot(store)).toBe(json);
    const parsed = JSON.parse(exportPerfSnapshot(snap)) as {
      observerActive: boolean;
      material: { theme: string; renderStrategy: string; capabilityMaxTier: number };
      queries: { totalRequests: number; p95DurationMs: number | null };
    };
    expect(parsed.observerActive).toBe(true);
    expect(parsed.material.theme).toBe("glass");
    expect(parsed.material.renderStrategy).toBe("worker-webgl");
    expect(parsed.material.capabilityMaxTier).toBe(2);
    expect(parsed.queries.totalRequests).toBe(2);

    // 关闭门控后彻底停止采集
    collector.setTelemetryActive(false, qc);
    expect(collector.isActive()).toBe(false);
    await qc.fetchQuery({ queryKey: ["perf-after-stop"], queryFn: async () => "ignored" });
    expect(collector.getQuerySnapshot().totalRequests).toBe(2);

    collector.setTelemetryActive(false);
    qc.clear();
  });
});

describe("性能悬浮 HUD（纯观测者）与设置诊断面板", () => {
  it("默认关闭时不挂载 HUD；开启后 HUD 严格作为纯观测者呈现材质档位与渲染策略", async () => {
    const user = userEvent.setup();
    await renderWithProviders(<PerformanceSettingsPanel />, { theme: "dark" });

    // 默认关闭 HUD，页面中无 data-perf-hud
    expect(document.querySelector("[data-perf-hud]")).toBeNull();

    // 开启实时性能 HUD 开关
    const hudSwitch = screen.getByRole("switch", { name: /实时性能悬浮 HUD/ });
    await user.click(hudSwitch);

    await waitFor(() => {
      const hud = document.querySelector("[data-perf-hud]");
      expect(hud).not.toBeNull();
      expect(hud?.getAttribute("data-perf-observer")).toBe("pure");
      // 纯观测者：HUD 内不包含任何反向修改降级/策略的按钮
      expect(hud?.textContent).not.toContain("恢复自动档位");
    });

    // 手动封顶到 Tier 1
    const tier1Radio = screen.getByRole("radio", { name: /Tier 1/ });
    await user.click(tier1Radio);
    expect(tier1Radio).toHaveAttribute("aria-checked", "true");

    // 设置面板中的恢复自动档位按钮可用
    const [restoreBtn] = screen.getAllByRole("button", { name: /恢复自动档位/ });
    expect(restoreBtn).toBeDefined();
    if (restoreBtn) await user.click(restoreBtn);
    expect(screen.getByRole("radio", { name: /自动/ })).toHaveAttribute("aria-checked", "true");

    // 点击 HUD 关闭按钮可隐藏 HUD
    const closeBtn = screen.getByRole("button", { name: /关闭性能 HUD/ });
    await user.click(closeBtn);
    await waitFor(() => {
      expect(document.querySelector("[data-perf-hud]")).toBeNull();
    });
  });

  it("可通过 updatePerfPrefs 直接开启 HUD 并折叠", async () => {
    const user = userEvent.setup();
    updatePerfPrefs({ hudEnabled: true });
    await renderWithProviders(<div />, { theme: "dark" });

    expect(document.querySelector("[data-perf-hud]")).not.toBeNull();
    const hud = await screen.findByRole("complementary", { name: /实时性能监控 HUD/ });
    expect(hud).toHaveAttribute("data-hud-mode", "panel");
    const collapseBtn = screen.getByRole("button", { name: /折叠为迷你徽章/ });
    await user.click(collapseBtn);
    expect(screen.getByRole("button", { name: /展开完整性能面板/ })).toBeInTheDocument();
    expect(hud).toHaveAttribute("data-hud-mode", "badge");
  });
});

describe("PerfProvider StrictMode 激活租约", () => {
  it("真实 <StrictMode> 双跑 effect 后 hydration 仍能到 Stage 2", () => {
    // 手动帧/空闲队列：注水 Stage 0→1→2 由测试确定性推进，不依赖 jsdom 真实 rAF（16ms 定时器）
    // 与 idle 回落 setTimeout 在高负载下能否于 waitFor 期限内被事件循环调度。
    const frames = new Map<number, FrameRequestCallback>();
    const idles = new Map<number, IdleRequestCallback>();
    let nextId = 1;
    let scheduledFrames = 0;
    let canceledFrames = 0;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      const id = nextId++;
      scheduledFrames += 1;
      frames.set(id, cb);
      return id;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      if (frames.delete(id)) canceledFrames += 1;
    });
    const idleWindow = window as unknown as {
      requestIdleCallback?: (cb: IdleRequestCallback, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const hadIdle = Object.prototype.hasOwnProperty.call(idleWindow, "requestIdleCallback");
    const hadCancelIdle = Object.prototype.hasOwnProperty.call(idleWindow, "cancelIdleCallback");
    const origIdle = idleWindow.requestIdleCallback;
    const origCancelIdle = idleWindow.cancelIdleCallback;
    idleWindow.requestIdleCallback = (cb) => {
      const id = nextId++;
      idles.set(id, cb);
      return id;
    };
    idleWindow.cancelIdleCallback = (id) => {
      idles.delete(id);
    };

    // 本用例前提是默认动效模式：显式清除可能残留的 data-motion="reduce"，避免 aurora 就绪被减弱动效合法关闭。
    delete document.documentElement.dataset.motion;

    function Probe() {
      const snap = useHydrationSnapshot();
      return (
        <div
          data-testid="hydration"
          data-stage={snap.stage}
          data-aurora={String(snap.auroraInteractiveReady)}
          data-idle={String(snap.idleModulesReady)}
        />
      );
    }

    const flushFrames = () => {
      const pending = [...frames.values()];
      frames.clear();
      act(() => {
        for (const cb of pending) cb(performance.now());
      });
      return pending.length;
    };
    const flushIdles = () => {
      const pending = [...idles.values()];
      idles.clear();
      act(() => {
        for (const cb of pending) cb({ didTimeout: false, timeRemaining: () => 50 });
      });
      return pending.length;
    };

    try {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <StrictMode>
          <QueryClientProvider client={qc}>
            <PerfProvider>
              <Probe />
            </PerfProvider>
          </QueryClientProvider>
        </StrictMode>,
      );

      // 真实 StrictMode：effect 激活 → cleanup 撤销租约（取消首帧）→ 再次激活签发新租约。
      expect(scheduledFrames).toBeGreaterThanOrEqual(2);
      expect(canceledFrames).toBeGreaterThanOrEqual(1);
      // 质量监测循环（轨 B）同样占用 rAF，故只要求仍有待执行帧；租约是否存活由后续逐帧推进结果判定。
      expect(frames.size).toBeGreaterThanOrEqual(1);

      const hydration = () => screen.getByTestId("hydration");
      expect(hydration().getAttribute("data-stage")).toBe("0");
      expect(hydration().getAttribute("data-aurora")).toBe("false");
      expect(hydration().getAttribute("data-idle")).toBe("false");

      // 第一帧：仍处于 Stage 0，第二帧才确认首帧落地。
      expect(flushFrames()).toBeGreaterThanOrEqual(1);
      expect(hydration().getAttribute("data-stage")).toBe("0");

      // 第二帧：进入 Stage 1，极光交互就绪，并登记 idle 回调；空闲模块尚未释放。
      expect(flushFrames()).toBeGreaterThanOrEqual(1);
      expect(hydration().getAttribute("data-stage")).toBe("1");
      expect(hydration().getAttribute("data-aurora")).toBe("true");
      expect(hydration().getAttribute("data-idle")).toBe("false");
      expect(idles.size).toBe(1);

      // idle：进入 Stage 2。
      expect(flushIdles()).toBeGreaterThanOrEqual(1);
      expect(hydration().getAttribute("data-stage")).toBe("2");
      expect(hydration().getAttribute("data-aurora")).toBe("true");
      expect(hydration().getAttribute("data-idle")).toBe("true");
    } finally {
      if (hadIdle) idleWindow.requestIdleCallback = origIdle;
      else Reflect.deleteProperty(idleWindow, "requestIdleCallback");
      if (hadCancelIdle) idleWindow.cancelIdleCallback = origCancelIdle;
      else Reflect.deleteProperty(idleWindow, "cancelIdleCallback");
    }
  });
});
