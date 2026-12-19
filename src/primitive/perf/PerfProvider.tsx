import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useOptionalTheme } from "../../theme/theme-context";
import type { MaterialTier, SurfaceMode, ThemeName } from "../../theme/types";
import { applyPerfDegradedAttribute, PerfGovernor } from "./governor";
import { updatePerfPrefs, usePerfPrefs } from "./prefs";
import { exportPerfSnapshot, PerfTelemetryCollector } from "./telemetry";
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
      onWindowSample: ({ fps, longTasksInWindow }) => {
        if (!this.prefs.autoDowngrade || this.prefs.manualTierOverride !== null) return;
        const decision = this.governor.recordWindow({
          fps,
          longTasksInWindow,
          currentTier: this.material.materialTier,
        });
        this.collector.setDroppedWindows(decision.state.droppedWindows);
        if (decision.changed) {
          this.material = {
            ...this.material,
            ceiling: decision.state.autoCeiling,
            degraded: decision.state.degraded,
            degradeReason: decision.state.degradeReason,
          };
          if (decision.state.autoCeiling !== null) {
            this.setMaterialTierCeiling?.(decision.state.autoCeiling);
            applyPerfDegradedAttribute(decision.state.autoCeiling === 0);
          }
          this.emit();
        }
      },
    });
    this.snapshot = this.collector.buildSnapshot({ ...this.material }, this.prefs);
  }

  private emit(): void {
    this.snapshot = this.collector.buildSnapshot({ ...this.material }, this.prefs);
    for (const listener of this.listeners) {
      listener();
    }
  }

  start(queryClient: QueryClient): void {
    this.collector.startObservers(queryClient);
    this.emit();
  }

  dispose(): void {
    this.collector.dispose();
    applyPerfDegradedAttribute(false);
  }

  setFrameSamplingEnabled(enabled: boolean): void {
    this.collector.setFrameSamplingEnabled(enabled);
  }

  sync(input: {
    prefs: PerfPrefs;
    theme: ThemeName;
    surfaceMode: SurfaceMode;
    materialTier: MaterialTier;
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

/**
 * 前端性能监控与自适应降级 Provider：
 * 位于 QueryClientProvider 与 ThemeProvider 内部；
 * 通过外部订阅通道向 PerfHud / 设置诊断页推送快照，避免每秒采样引发全站 React 树重绘。
 */
export function PerfProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const theme = useOptionalTheme();
  const prefs = usePerfPrefs();
  const [liveRetainers, setLiveRetainers] = useState(0);

  const [engine] = useState<PerfEngine>(
    () =>
      new PerfEngine(
        {
          theme: theme?.theme ?? "dark",
          surfaceMode: theme?.manifest.surfaceMode ?? "solid",
          materialTier: theme?.materialTier ?? 0,
          ceiling: theme?.materialTierCeiling ?? null,
          degraded: false,
          degradeReason: null,
        },
        prefs,
        theme?.setMaterialTierCeiling,
      ),
  );

  const setCeiling = theme?.setMaterialTierCeiling;
  const activeTheme = theme?.theme ?? "dark";
  const activeSurfaceMode = theme?.manifest.surfaceMode ?? "solid";
  const activeMaterialTier = theme?.materialTier ?? 0;

  useEffect(() => {
    engine.sync({
      prefs,
      theme: activeTheme,
      surfaceMode: activeSurfaceMode,
      materialTier: activeMaterialTier,
      setCeiling,
    });
  }, [engine, prefs, activeTheme, activeSurfaceMode, activeMaterialTier, setCeiling]);

  useEffect(() => {
    engine.start(queryClient);
    return () => {
      engine.dispose();
    };
  }, [engine, queryClient]);

  // 按需控制 rAF 帧率采样：HUD 关闭、无诊断面板订阅且当前主题本身为 Tier 0 实色时零 rAF 开销
  const shouldSampleFrames =
    prefs.hudEnabled ||
    liveRetainers > 0 ||
    (prefs.autoDowngrade && prefs.manualTierOverride === null && activeMaterialTier > 0);

  useEffect(() => {
    engine.setFrameSamplingEnabled(shouldSampleFrames);
  }, [engine, shouldSampleFrames]);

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
    return exportPerfSnapshot(engine.getSnapshot());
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
