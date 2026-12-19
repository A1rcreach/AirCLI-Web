import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import type { MaterialTier } from "../../theme/types";
import type { PerfPrefs, PerfSnapshot } from "./types";

export interface PerfController {
  subscribeSnapshot: (listener: () => void) => () => void;
  getSnapshot: () => PerfSnapshot;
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

export function useRetainPerfSampling(active = true): void {
  const controller = useOptionalPerfController();
  useEffect(() => {
    if (!active || !controller) return;
    return controller.retainLiveSampling();
  }, [active, controller]);
}

export type { PerfPrefs, PerfSnapshot };
