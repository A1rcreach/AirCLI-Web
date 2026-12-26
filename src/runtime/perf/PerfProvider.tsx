import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { MaterialTier, SurfaceMode, ThemeName } from "../../primitive/theme/types";
import { isMotionReduced } from "../../primitive/reduced-motion";
import { useMotionReduced } from "../reduced-motion";
import { defaultRenderRegistry, getRenderCapability, type RenderCapability, type RenderStrategyId } from "../../primitive/render";
import {
  applyRenderQualityAttributes,
  clearRenderQualityAttributes,
  INITIAL_RENDER_QUALITY_SNAPSHOT,
  QualityMonitorRunner,
  QualityRegulator,
  type QualityDecision,
  type RenderQualitySnapshot,
} from "./quality";
import { HydrationScheduler, type HydrationSnapshot } from "./hydration";
import { updatePerfPrefs, usePerfPrefs } from "./prefs";
import { PerfTelemetryCollector, persistPerfSnapshot } from "./telemetry";
import { PerfContext, type PerfController } from "./perf-context";
import type { MaterialPerfState, PerfPrefs, PerfSnapshot } from "./types";

class PerfEngine {
  private readonly regulator = new QualityRegulator();
  private readonly trackARunner: PerfTelemetryCollector;
  private readonly trackBRunner: QualityMonitorRunner;
  private readonly hydration: HydrationScheduler;
  private readonly listeners = new Set<() => void>();
  private readonly qualityListeners = new Set<() => void>();
  private quality: RenderQualitySnapshot = INITIAL_RENDER_QUALITY_SNAPSHOT;
  private snapshot: PerfSnapshot;
  private material: MaterialPerfState;
  private prefs: PerfPrefs;
  private setMaterialTierCeiling: ((tier: MaterialTier | null) => void) | undefined;

  constructor(
    initialMaterial: MaterialPerfState,
    initialPrefs: PerfPrefs,
    initialCapability: RenderCapability,
    initialReducedMotion: boolean,
    initialSetCeiling: ((tier: MaterialTier | null) => void) | undefined,
  ) {
    this.material = initialMaterial;
    this.prefs = initialPrefs;
    this.setMaterialTierCeiling = initialSetCeiling;

    // 首屏分阶段注水调度器（由 Layer 1 RenderCapabilityProbe + 用户手动封顶 + reducedMotion 联合驱动）
    this.hydration = new HydrationScheduler({
      capability: initialCapability,
      reducedMotion: initialReducedMotion,
      ceiling: initialMaterial.ceiling,
    });

    // 轨 A：严格纯观测采集器（默认关闭零开销，不驱动降档）
    this.trackARunner = new PerfTelemetryCollector({
      onChange: () => this.emit(),
    });

    // 轨 B：Layer 2 滞回质量调节 + Layer 3 硬下限挂起与自动恢复（不改写 Layer 1 静态能力与材质档位）
    this.trackBRunner = new QualityMonitorRunner({
      regulator: this.regulator,
      onDecision: (decision) => this.applyQualityDecision(decision),
    });

    this.snapshot = this.trackARunner.buildSnapshot({ ...this.material }, this.prefs);
  }

  private regulationEnabled(): boolean {
    return this.prefs.autoDowngrade && this.prefs.manualTierOverride === null;
  }

  private applyQualityDecision(decision: QualityDecision): void {
    if (!this.regulationEnabled()) return;
    this.publishQuality(decision.state);
  }

  private publishQuality(next: RenderQualitySnapshot): void {
    this.trackARunner.setDroppedWindows(this.regulator.getStrainStreak());
    applyRenderQualityAttributes(next);
    const changed = next !== this.quality;
    this.quality = next;
    this.material = {
      ...this.material,
      qualityLevel: next.level,
      shaderSuspended: next.shaderSuspended,
      degraded: next.reduced,
      degradeReason: next.reason,
    };
    this.emit();
    if (changed) {
      for (const listener of this.qualityListeners) listener();
    }
  }

  private emit(): void {
    this.snapshot = this.trackARunner.buildSnapshot({ ...this.material }, this.prefs);
    for (const listener of this.listeners) {
      listener();
    }
  }

  activate(): void {
    this.hydration.activate();
  }

  setTelemetryActive(active: boolean, queryClient: QueryClient): void {
    this.trackARunner.setTelemetryActive(active, queryClient);
  }

  setQualityRegulationActive(active: boolean): void {
    this.trackBRunner.setEnabled(active);
  }

  subscribeQuality = (listener: () => void): (() => void) => {
    this.qualityListeners.add(listener);
    return () => {
      this.qualityListeners.delete(listener);
    };
  };

  getQualitySnapshot = (): RenderQualitySnapshot => {
    return this.quality;
  };

  deactivate(): void {
    this.hydration.deactivate();
    this.trackARunner.setTelemetryActive(false);
    this.trackBRunner.setEnabled(false);
    clearRenderQualityAttributes();
  }

  sync(input: {
    prefs: PerfPrefs;
    theme: ThemeName;
    surfaceMode: SurfaceMode;
    materialTier: MaterialTier;
    capability: RenderCapability;
    renderStrategy: RenderStrategyId;
    reducedMotion: boolean;
    setCeiling: ((tier: MaterialTier | null) => void) | undefined;
  }): void {
    this.prefs = input.prefs;
    this.setMaterialTierCeiling = input.setCeiling;

    // 材质档位封顶只来自用户手动选择；运行期质量治理只缩放视觉复杂度
    const effectiveCeiling: MaterialTier | null = input.prefs.manualTierOverride;

    input.setCeiling?.(effectiveCeiling);
    const regulating = this.regulationEnabled();
    if (!regulating) {
      this.regulator.reset();
    }
    const quality = regulating ? this.regulator.getState() : INITIAL_RENDER_QUALITY_SNAPSHOT;
    applyRenderQualityAttributes(quality);
    this.hydration.updateConstraints({
      capability: input.capability,
      reducedMotion: input.reducedMotion,
      ceiling: effectiveCeiling,
    });

    this.material = {
      theme: input.theme,
      surfaceMode: input.surfaceMode,
      materialTier: input.materialTier,
      capabilityMaxTier: input.capability.maxMaterialTier,
      renderStrategy: input.renderStrategy,
      capabilityReason: input.capability.reason,
      ceiling: effectiveCeiling,
      qualityLevel: quality.level,
      shaderSuspended: quality.shaderSuspended,
      degraded: quality.reduced,
      degradeReason: quality.reason,
    };
    const qualityChanged = quality !== this.quality;
    this.quality = quality;
    this.emit();
    if (qualityChanged) {
      for (const listener of this.qualityListeners) listener();
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): PerfSnapshot => {
    return this.snapshot;
  };

  subscribeHydration = (listener: () => void): (() => void) => {
    return this.hydration.subscribe(listener);
  };

  getHydrationSnapshot = (): HydrationSnapshot => {
    return this.hydration.getSnapshot();
  };

  resetQualityRegulation(): void {
    this.regulator.reset();
    this.trackARunner.setDroppedWindows(0);
    this.publishQuality(INITIAL_RENDER_QUALITY_SNAPSHOT);
  }

  restoreAutoTier(): void {
    this.resetQualityRegulation();
    updatePerfPrefs({ manualTierOverride: null });
    this.setMaterialTierCeiling?.(null);
    this.hydration.updateConstraints({ ceiling: null });
    this.material = {
      ...this.material,
      ceiling: null,
      degraded: false,
      degradeReason: null,
    };
    this.emit();
  }
}

export interface PerfThemeInput {
  readonly theme: ThemeName;
  readonly surfaceMode: SurfaceMode;
  readonly materialTier: MaterialTier;
  readonly renderCapability?: RenderCapability;
  readonly setMaterialTierCeiling?: (tier: MaterialTier | null) => void;
}

export function PerfProvider({ children, themeInput }: { children: ReactNode; themeInput?: PerfThemeInput }) {
  const queryClient = useQueryClient();
  const prefs = usePerfPrefs();
  const reducedMotion = useMotionReduced();
  const [liveRetainers, setLiveRetainers] = useState(0);

  const activeTheme: ThemeName = themeInput?.theme ?? "dark";
  const activeSurfaceMode: SurfaceMode = themeInput?.surfaceMode ?? "solid";
  const activeMaterialTier: MaterialTier = themeInput?.materialTier ?? 1;
  const activeCapability: RenderCapability = themeInput?.renderCapability ?? getRenderCapability();
  const boundStrategyId: RenderStrategyId = defaultRenderRegistry.getBoundStrategy().id;
  const setCeiling = themeInput?.setMaterialTierCeiling;

  const [engine] = useState(
    () =>
      new PerfEngine(
        {
          theme: activeTheme,
          surfaceMode: activeSurfaceMode,
          materialTier: activeMaterialTier,
          capabilityMaxTier: activeCapability.maxMaterialTier,
          renderStrategy: boundStrategyId,
          capabilityReason: activeCapability.reason,
          ceiling: prefs.manualTierOverride,
          qualityLevel: "full",
          shaderSuspended: false,
          degraded: false,
          degradeReason: null,
        },
        prefs,
        activeCapability,
        isMotionReduced(),
        setCeiling,
      ),
  );

  useEffect(() => {
    engine.sync({
      prefs,
      theme: activeTheme,
      surfaceMode: activeSurfaceMode,
      materialTier: activeMaterialTier,
      capability: activeCapability,
      renderStrategy: boundStrategyId,
      reducedMotion,
      setCeiling,
    });
  }, [engine, prefs, activeTheme, activeSurfaceMode, activeMaterialTier, activeCapability, boundStrategyId, reducedMotion, setCeiling]);

  useEffect(() => {
    engine.activate();
    return () => {
      engine.deactivate();
    };
  }, [engine]);

  // 轨 A 门控：HUD 关闭且无设置诊断页订阅时零 PerformanceObserver / QueryCache / 观测 rAF 开销
  const telemetryActive = prefs.hudEnabled || liveRetainers > 0;
  useEffect(() => {
    engine.setTelemetryActive(telemetryActive, queryClient);
  }, [engine, telemetryActive, queryClient]);

  // 轨 B 独立治理：仅当开启自动调节且无手动封顶时运行；质量降档与挂起期间持续监测以支持自动恢复
  const regulationActive = prefs.autoDowngrade && prefs.manualTierOverride === null;
  useEffect(() => {
    engine.setQualityRegulationActive(regulationActive);
  }, [engine, regulationActive]);

  const setHudEnabled = useCallback((enabled: boolean) => {
    updatePerfPrefs({ hudEnabled: enabled });
  }, []);

  const setAutoDowngrade = useCallback(
    (enabled: boolean) => {
      if (!enabled) engine.resetQualityRegulation();
      updatePerfPrefs({ autoDowngrade: enabled });
    },
    [engine],
  );

  const setManualTierOverride = useCallback(
    (tier: MaterialTier | null) => {
      if (tier !== null) engine.resetQualityRegulation();
      updatePerfPrefs({ manualTierOverride: tier });
    },
    [engine],
  );

  const restoreAutoTier = useCallback(() => {
    engine.restoreAutoTier();
  }, [engine]);

  const exportSnapshotJson = useCallback(() => {
    return persistPerfSnapshot(engine.getSnapshot());
  }, [engine]);

  const retainLiveSampling = useCallback(() => {
    setLiveRetainers((n) => n + 1);
    return () => {
      setLiveRetainers((n) => Math.max(0, n - 1));
    };
  }, []);

  const controller = useMemo<PerfController>(
    () => ({
      subscribeSnapshot: engine.subscribe,
      getSnapshot: engine.getSnapshot,
      subscribeHydration: engine.subscribeHydration,
      getHydrationSnapshot: engine.getHydrationSnapshot,
      subscribeQuality: engine.subscribeQuality,
      getQualitySnapshot: engine.getQualitySnapshot,
      setHudEnabled,
      setAutoDowngrade,
      setManualTierOverride,
      restoreAutoTier,
      exportSnapshotJson,
      retainLiveSampling,
    }),
    [
      engine,
      setHudEnabled,
      setAutoDowngrade,
      setManualTierOverride,
      restoreAutoTier,
      exportSnapshotJson,
      retainLiveSampling,
    ],
  );

  return <PerfContext.Provider value={controller}>{children}</PerfContext.Provider>;
}
