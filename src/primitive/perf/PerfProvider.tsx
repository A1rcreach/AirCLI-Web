import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useOptionalTheme } from "../../theme/theme-context";
import type { MaterialTier, SurfaceMode, ThemeName } from "../../theme/types";
import { isMotionReduced, useMotionReduced } from "../reduced-motion";
import { defaultRenderRegistry, getRenderCapability, type RenderCapability, type RenderStrategyId } from "../render";
import {
  AdaptiveDowngradeRunner,
  applyPerfDegradedAttribute,
  PerfGovernor,
  type GovernorDecision,
} from "./governor";
import { HydrationScheduler, type HydrationSnapshot } from "./hydration";
import { updatePerfPrefs, usePerfPrefs } from "./prefs";
import { PerfTelemetryCollector, persistPerfSnapshot } from "./telemetry";
import { PerfContext, type PerfController } from "./perf-context";
import type { MaterialPerfState, PerfPrefs, PerfSnapshot } from "./types";

class PerfEngine {
  private readonly governor = new PerfGovernor();
  private readonly trackARunner: PerfTelemetryCollector;
  private readonly trackBRunner: AdaptiveDowngradeRunner;
  private readonly hydration: HydrationScheduler;
  private readonly listeners = new Set<() => void>();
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

    // 首屏分阶段注水调度器（由 RenderCapabilityProbe + PerfGovernor + reducedMotion 联合驱动）
    this.hydration = new HydrationScheduler({
      capability: initialCapability,
      reducedMotion: initialReducedMotion,
      ceiling: initialMaterial.ceiling,
    });

    // 轨 A：严格纯观测采集器（默认关闭零开销，不驱动降档）
    this.trackARunner = new PerfTelemetryCollector({
      onChange: () => this.emit(),
    });

    // 轨 B：独立自适应降档守卫（通过共享能力上限平滑降档 Tier 2 -> 1 -> 0 并暂停非必要动效）
    this.trackBRunner = new AdaptiveDowngradeRunner({
      governor: this.governor,
      getContext: () => ({
        currentTier: this.material.materialTier,
        capabilityMaxTier: this.material.capabilityMaxTier,
      }),
      onDecision: (decision) => this.applyGovernorDecision(decision),
    });

    this.snapshot = this.trackARunner.buildSnapshot({ ...this.material }, this.prefs);
  }

  private applyGovernorDecision(decision: GovernorDecision): void {
    if (!this.prefs.autoDowngrade || this.prefs.manualTierOverride !== null) return;
    this.trackARunner.setDroppedWindows(decision.state.droppedWindows);
    this.material = {
      ...this.material,
      ceiling: decision.state.autoCeiling,
      degraded: decision.state.degraded,
      degradeReason: decision.state.degradeReason,
    };
    this.hydration.updateConstraints({ ceiling: decision.state.autoCeiling });
    if (decision.state.autoCeiling !== null) {
      this.setMaterialTierCeiling?.(decision.state.autoCeiling);
    }
    applyPerfDegradedAttribute(decision.state.motionPaused);
    this.emit();
  }

  private emit(): void {
    this.snapshot = this.trackARunner.buildSnapshot({ ...this.material }, this.prefs);
    for (const listener of this.listeners) {
      listener();
    }
  }

  startHydration(): void {
    this.hydration.start();
  }

  setTelemetryActive(active: boolean, queryClient: QueryClient): void {
    this.trackARunner.setTelemetryActive(active, queryClient);
  }

  setAdaptiveDowngradeActive(active: boolean): void {
    this.trackBRunner.setEnabled(active);
  }

  dispose(): void {
    this.hydration.dispose();
    this.trackARunner.dispose();
    this.trackBRunner.dispose();
    applyPerfDegradedAttribute(false);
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

    const govState = this.governor.getState();
    const effectiveCeiling: MaterialTier | null =
      input.prefs.manualTierOverride !== null
        ? input.prefs.manualTierOverride
        : input.prefs.autoDowngrade
          ? govState.autoCeiling
          : null;

    input.setCeiling?.(effectiveCeiling);
    applyPerfDegradedAttribute(
      input.prefs.manualTierOverride === null && input.prefs.autoDowngrade && govState.motionPaused,
    );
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
      degraded: input.prefs.manualTierOverride === null && input.prefs.autoDowngrade && govState.degraded,
      degradeReason: input.prefs.manualTierOverride === null && input.prefs.autoDowngrade ? govState.degradeReason : null,
    };
    this.emit();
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

  resetGovernor(): void {
    this.governor.reset();
    this.trackARunner.setDroppedWindows(0);
    applyPerfDegradedAttribute(false);
  }

  restoreAutoTier(): void {
    this.resetGovernor();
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

export function PerfProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const themeCtx = useOptionalTheme();
  const prefs = usePerfPrefs();
  const reducedMotion = useMotionReduced();
  const [liveRetainers, setLiveRetainers] = useState(0);

  const activeTheme: ThemeName = themeCtx?.theme ?? "dark";
  const activeSurfaceMode: SurfaceMode = themeCtx?.manifest.surfaceMode ?? "solid";
  const activeMaterialTier: MaterialTier = themeCtx?.materialTier ?? 1;
  const activeCapability: RenderCapability = themeCtx?.renderCapability ?? getRenderCapability();
  const boundStrategyId: RenderStrategyId = defaultRenderRegistry.getBoundStrategy().id;
  const setCeiling = themeCtx?.setMaterialTierCeiling;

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
    engine.startHydration();
    return () => {
      engine.dispose();
    };
  }, [engine]);

  // 轨 A 门控：HUD 关闭且无设置诊断页订阅时零 PerformanceObserver / QueryCache / 观测 rAF 开销
  const telemetryActive = prefs.hudEnabled || liveRetainers > 0;
  useEffect(() => {
    engine.setTelemetryActive(telemetryActive, queryClient);
  }, [engine, telemetryActive, queryClient]);

  // 轨 B 独立守卫：仅当开启自动降级、无手动封顶且当前档位高于 Tier 0 时运行轻量降档循环
  const downgradeActive =
    prefs.autoDowngrade &&
    prefs.manualTierOverride === null &&
    Math.min(activeMaterialTier, activeCapability.maxMaterialTier) > 0;
  useEffect(() => {
    engine.setAdaptiveDowngradeActive(downgradeActive);
  }, [engine, downgradeActive]);

  const setHudEnabled = useCallback((enabled: boolean) => {
    updatePerfPrefs({ hudEnabled: enabled });
  }, []);

  const setAutoDowngrade = useCallback(
    (enabled: boolean) => {
      if (!enabled) engine.resetGovernor();
      updatePerfPrefs({ autoDowngrade: enabled });
    },
    [engine],
  );

  const setManualTierOverride = useCallback(
    (tier: MaterialTier | null) => {
      if (tier !== null) engine.resetGovernor();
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
