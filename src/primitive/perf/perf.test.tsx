import { afterEach, describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient } from "@tanstack/react-query";
import { renderWithProviders } from "../../testing/render-with-providers";
import { PerformanceSettingsPanel } from "../../settings/PerformanceSettingsPanel";
import {
  applyPerfDegradedAttribute,
  DEFAULT_PERF_PREFS,
  exportPerfSnapshot,
  loadPerfPrefs,
  loadPersistedPerfSnapshot,
  PERF_PREFS_STORAGE_KEY,
  PERF_SNAPSHOT_STORAGE_KEY,
  PerfGovernor,
  PerfTelemetryCollector,
  persistPerfSnapshot,
  resetPerfPrefsCache,
  savePerfPrefs,
  updatePerfPrefs,
} from "./index";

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
  applyPerfDegradedAttribute(false);
});

describe("性能模块本机偏好（prefs）", () => {
  it("默认关闭 HUD、开启自适应降级、材质封顶为自动，且仅持久化至 localStorage", () => {
    const store = memoryStorage();
    expect(loadPerfPrefs(store)).toEqual(DEFAULT_PERF_PREFS);

    savePerfPrefs({ hudEnabled: true, autoDowngrade: false, manualTierOverride: 1 }, store);
    expect(loadPerfPrefs(store)).toEqual({
      hudEnabled: true,
      autoDowngrade: false,
      manualTierOverride: 1,
    });

    // 非法 JSON 或非法档位值自动回落默认
    store.setItem(PERF_PREFS_STORAGE_KEY, '{"hudEnabled":true,"manualTierOverride":99}');
    expect(loadPerfPrefs(store)).toEqual({
      hudEnabled: true,
      autoDowngrade: true,
      manualTierOverride: null,
    });
  });
});

describe("自适应材质降级守卫（PerfGovernor）", () => {
  it("连续 3 个窗口低于 42 FPS 时平滑逐级降级（Tier 2 -> Tier 1 -> Tier 0），恢复后清空状态", () => {
    const gov = new PerfGovernor({ fpsThreshold: 42, consecutiveWindows: 3, longTasksThreshold: 3 });

    // 2 个低帧率窗口尚未达到阈值，不降级
    expect(gov.recordWindow({ fps: 35, longTasksInWindow: 0, currentTier: 2 }).state.degraded).toBe(false);
    expect(gov.recordWindow({ fps: 38, longTasksInWindow: 0, currentTier: 2 }).state.droppedWindows).toBe(2);

    // 第 3 个窗口触发从 Tier 2 -> Tier 1 降级
    const step1 = gov.recordWindow({ fps: 32, longTasksInWindow: 0, currentTier: 2 });
    expect(step1.changed).toBe(true);
    expect(step1.state.degraded).toBe(true);
    expect(step1.state.autoCeiling).toBe(1);

    // 正常帧率窗口重置连续计数
    expect(gov.recordWindow({ fps: 58, longTasksInWindow: 0, currentTier: 1 }).state.droppedWindows).toBe(0);

    // 连续 3 个高频 Long Task 窗口触发 Tier 1 -> Tier 0 降级
    gov.recordWindow({ fps: 55, longTasksInWindow: 4, currentTier: 1 });
    gov.recordWindow({ fps: 55, longTasksInWindow: 3, currentTier: 1 });
    const step2 = gov.recordWindow({ fps: 55, longTasksInWindow: 5, currentTier: 1 });
    expect(step2.state.autoCeiling).toBe(0);

    // 写入与清除 data-perf-degraded 属性
    applyPerfDegradedAttribute(true);
    expect(document.documentElement.dataset.perfDegraded).toBe("true");
    applyPerfDegradedAttribute(false);
    expect(document.documentElement.dataset.perfDegraded).toBeUndefined();

    // 一键恢复自动档位
    const restored = gov.reset();
    expect(restored.changed).toBe(true);
    expect(restored.state).toEqual({
      droppedWindows: 0,
      autoCeiling: null,
      degraded: false,
      motionPaused: false,
      degradeReason: null,
    });
  });

  it("轨 B 结合共享 RenderCapability.maxMaterialTier 与持续掉帧计数平滑降档并在 Tier 0 置位 motionPaused", () => {
    const gov = new PerfGovernor({ fpsThreshold: 42, frameDropsThreshold: 8, consecutiveWindows: 2 });

    // 能力上限为 Tier 1 时，连续 2 个高频掉帧窗口直接从 Tier 1 降档至 Tier 0 并暂停非必要动效
    const w1 = gov.recordWindow({ fps: 55, frameDropsInWindow: 10, longTasksInWindow: 0, currentTier: 2, capabilityMaxTier: 1 });
    expect(w1.state.degraded).toBe(false);
    expect(w1.state.motionPaused).toBe(false);

    const w2 = gov.recordWindow({ fps: 54, frameDropsInWindow: 12, longTasksInWindow: 0, currentTier: 2, capabilityMaxTier: 1 });
    expect(w2.changed).toBe(true);
    expect(w2.state.autoCeiling).toBe(0);
    expect(w2.state.degraded).toBe(true);
    expect(w2.state.motionPaused).toBe(true);
    expect(w2.state.degradeReason).toContain("drops>=8");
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

    collector.dispose();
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
    const collapseBtn = screen.getByRole("button", { name: /折叠性能 HUD/ });
    await user.click(collapseBtn);
    expect(screen.getByRole("button", { name: /展开性能 HUD/ })).toBeInTheDocument();
  });
});
