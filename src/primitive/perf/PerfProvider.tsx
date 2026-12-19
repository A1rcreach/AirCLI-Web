import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useOptionalTheme } from "../../theme/theme-context";
import type { MaterialTier, SurfaceMode, ThemeName } from "../../theme/types";
import { defaultRenderRegistry, getRenderCapability, type RenderCapability, type RenderStrategyId } from "../render";
import { applyPerfDegradedAttribute, PerfGovernor } from "./governor";
import { updatePerfPrefs, usePerfPrefs } from "./prefs";
import { PerfTelemetryCollector, persistPerfSnapshot } from "./telemetry";
import { PerfContext, type PerfController } from "./perf-context";
import type { MaterialPerfState, PerfPrefs, PerfSnapshot } from "./types";

class PerfEngine {
  private readonly governor = new PerfGovernor();
  private readonly collector: PerfTelemetryCollector;
  private readonly listeners = new Set<() => void>();
  private snapshot: PerfSnapshot;
  private material: MaterialPerfState;
  private prefs: PerfPrefs;
  private setMaterialTierCeiling: ((tier: MaterialTier | null) => void) | undefined;

  constructor(
    initialMaterial: MaterialPerfState,
    initialPrefs: PerfPrefs,
    initialSetCeiling: ((tier: MaterialTier | null) => void) | undefined,
  ) {
    this.material = initialMaterial;
    this.prefs = initialPrefs;
    this.setMaterialTierCeiling = initialSetCeiling;
    this.collector = new PerfTelemetryCollector({
      onChange: () => this.emit(),
    });
    this.snapshot = this.collector.buildSnapshot({ ...this.material }, this.prefs);
  }

  private emit(): void {
    this.snapshot = this.collector.buildSnapshot({ ...this.material }, this.prefs);
    for (const listener of this.listeners) {
      listener();
    }
  }

  setTelemetryActive(active: boolean, queryClient: QueryClient): void {
    this.collector.setTelemetryActive(active, queryClient);
  }

  dispose(): void {
    this.collector.dispose();
    applyPerfDegradedAttribute(false);
  }

  sync(input: {
    prefs: PerfPrefs;
    theme: ThemeName;
    surfaceMode: SurfaceMode;
    materialTier: MaterialTier;
    capability: RenderCapability;
    renderStrategy: RenderStrategyId;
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
      input.prefs.manualTierOverride === null &&
        input.prefs.autoDowngrade &&
        govState.degraded &&
        govState.autoCeiling === 0,
    );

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

  resetGovernor(): void {
    this.governor.reset();
    this.collector.setDroppedWindows(0);
    applyPerfDegradedAttribute(false);
  }

  restoreAutoTier(): void {
    this.resetGovernor();
    updatePerfPrefs({ manualTierOverride: null });
    this.setMaterialTierCeiling?.(null);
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
      setCeiling,
    });
  }, [engine, prefs, activeTheme, activeSurfaceMode, activeMaterialTier, activeCapability, boundStrategyId, setCeiling]);

  useEffect(() => {
    return () => {
      engine.dispose();
    };
  }, [engine]);

  // 轨 A 严格门控：HUD 关闭且无设置诊断页订阅时零 PerformanceObserver / QueryCache / rAF 开销
  const telemetryActive = prefs.hudEnabled || liveRetainers > 0;
  useEffect(() => {
    engine.setTelemetryActive(telemetryActive, queryClient);
  }, [engine, telemetryActive, queryClient]);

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
