import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import type { MaterialTier } from "../../primitive/theme/types";
import {
  createStandaloneHydrationSnapshot,
  type HydrationSnapshot,
  type HydrationStage,
} from "./hydration";
import { INITIAL_RENDER_QUALITY_SNAPSHOT } from "./quality";
import type { RenderQualitySnapshot } from "./quality";
import type { PerfPrefs, PerfSnapshot } from "./types";

export interface PerfController {
  subscribeSnapshot: (listener: () => void) => () => void;
  getSnapshot: () => PerfSnapshot;
  subscribeHydration: (listener: () => void) => () => void;
  getHydrationSnapshot: () => HydrationSnapshot;
  subscribeQuality: (listener: () => void) => () => void;
  getQualitySnapshot: () => RenderQualitySnapshot;
  setHudEnabled: (enabled: boolean) => void;
  setAutoDowngrade: (enabled: boolean) => void;
  setManualTierOverride: (tier: MaterialTier | null) => void;
  restoreAutoTier: () => void;
  exportSnapshotJson: () => string;
  /** 供诊断面板在挂载期间按需启用实时帧率采样，卸载自动释放。 */
  retainLiveSampling: () => () => void;
}

export const PerfContext = createContext<PerfController | null>(null);

export function usePerfController(): PerfController {
  const ctx = useContext(PerfContext);
  if (!ctx) throw new Error("usePerfController 必须在 PerfProvider 内使用");
  return ctx;
}

export function useOptionalPerfController(): PerfController | null {
  return useContext(PerfContext);
}

/** 仅订阅快照的组件（如 PerfHud 与设置诊断页）会在采样变化时重绘，绝不触发全站重绘。 */
export function usePerfSnapshot(): PerfSnapshot {
  const controller = usePerfController();
  return useSyncExternalStore(controller.subscribeSnapshot, controller.getSnapshot, controller.getSnapshot);
}

const NOOP_SUBSCRIBE = () => () => {};

/**
 * 订阅首屏分阶段注水快照（Stage 0 -> Stage 1 -> Stage 2）。
 * 若组件在独立单测中脱离 PerfProvider 渲染，自动回落为遵循能力探测与减弱动效的就绪快照。
 */
export function useHydrationSnapshot(): HydrationSnapshot {
  const controller = useOptionalPerfController();
  const fallback = useMemo(() => createStandaloneHydrationSnapshot(), []);
  const getFallback = useMemo(() => () => fallback, [fallback]);
  return useSyncExternalStore(
    controller ? controller.subscribeHydration : NOOP_SUBSCRIBE,
    controller ? controller.getHydrationSnapshot : getFallback,
    controller ? controller.getHydrationSnapshot : getFallback,
  );
}

/** 便捷判定：当前分阶段注水是否已达到指定阶段（0 / 1 / 2）。 */
export function useHydrationReady(minStage: HydrationStage): boolean {
  return useHydrationSnapshot().stage >= minStage;
}

/**
 * 订阅 Layer 2 / Layer 3 运行期渲染质量快照（只读）。
 * 脱离 PerfProvider 时回落为 full 质量、未挂起。
 */
export function useRenderQualitySnapshot(): RenderQualitySnapshot {
  const controller = useOptionalPerfController();
  return useSyncExternalStore(
    controller ? controller.subscribeQuality : NOOP_SUBSCRIBE,
    controller ? controller.getQualitySnapshot : getStandaloneQuality,
    controller ? controller.getQualitySnapshot : getStandaloneQuality,
  );
}

const getStandaloneQuality = () => INITIAL_RENDER_QUALITY_SNAPSHOT;

export function useRetainPerfSampling(active = true): void {
  const controller = useOptionalPerfController();
  useEffect(() => {
    if (!active || !controller) return;
    return controller.retainLiveSampling();
  }, [active, controller]);
}

export type { HydrationSnapshot, HydrationStage, PerfPrefs, PerfSnapshot };
