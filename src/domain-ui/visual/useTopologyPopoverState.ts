import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { RegionCluster } from "../../primitive/geo";
import { useOptionalNavigationKey } from "../../runtime/keyboard";

export const DEFAULT_HOVER_ENTER_DELAY_MS = 40;
export const DEFAULT_HOVER_LEAVE_DELAY_MS = 140;

export interface UseTopologyPopoverStateOptions {
  readonly clusters: readonly RegionCluster[];
  /** 切换 2D / 3D 模式时自动对称重置浮窗 */
  readonly modeKey?: string;
  readonly enterDelayMs?: number;
  readonly leaveDelayMs?: number;
}

export interface TopologyPopoverState {
  readonly openClusterKey: string | null;
  readonly hoveredKey: string | null;
  readonly pinnedKey: string | null;
  readonly activeCluster: RegionCluster | null;
  readonly onBeaconEnter: (key: string) => void;
  readonly onBeaconLeave: (key: string) => void;
  readonly onBeaconFocus: (key: string) => void;
  readonly onBeaconBlur: () => void;
  readonly onBeaconTogglePin: (key: string) => void;
  readonly onPopoverEnter: () => void;
  readonly onPopoverLeave: () => void;
  readonly onCanvasBackgroundClick: (e: ReactMouseEvent<Element>) => void;
  readonly onKeyDown: (e: ReactKeyboardEvent<Element>) => void;
  readonly dismiss: () => void;
}

interface ScopedKey {
  readonly mode: string | undefined;
  readonly key: string;
}

function isInsidePopoverOrTrigger(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest("[data-topology-popover]") || target.closest("[data-topology-trigger]"),
  );
}

/**
 * 2D / 3D 地图共享浮窗状态机：
 * - 严格解耦主机墙地区筛选态（selectedRegion）与浮窗展示态（openClusterKey），筛选绝不永久钉死浮窗；
 * - 完整 Hover Intent（40ms 进入防瞬闪 + 140ms 离开桥接，移入浮窗取消关闭）；
 * - 完整关闭闭环：空白画布点击、全局 pointerdown 外部点击、Escape 键、模式切换及节点消失自动对称失效。
 */
export function useTopologyPopoverState({
  clusters,
  modeKey,
  enterDelayMs = DEFAULT_HOVER_ENTER_DELAY_MS,
  leaveDelayMs = DEFAULT_HOVER_LEAVE_DELAY_MS,
}: UseTopologyPopoverStateOptions): TopologyPopoverState {
  const [openEntry, setOpenEntry] = useState<ScopedKey | null>(null);
  const [hoveredEntry, setHoveredEntry] = useState<ScopedKey | null>(null);
  const [pinnedEntry, setPinnedEntry] = useState<ScopedKey | null>(null);

  const pinnedKey = pinnedEntry && pinnedEntry.mode === modeKey ? pinnedEntry.key : null;
  const hoveredKey = hoveredEntry && hoveredEntry.mode === modeKey ? hoveredEntry.key : null;
  const rawOpenKey = openEntry && openEntry.mode === modeKey ? openEntry.key : null;

  const activeCluster = useMemo(
    () => (rawOpenKey ? clusters.find((c) => c.region.key === rawOpenKey) ?? null : null),
    [rawOpenKey, clusters],
  );
  const openClusterKey = activeCluster ? activeCluster.region.key : null;

  const pinnedRef = useRef<string | null>(null);
  const openKeyRef = useRef<string | null>(null);
  const enterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    pinnedRef.current = pinnedKey;
    openKeyRef.current = openClusterKey;
  }, [pinnedKey, openClusterKey]);

  const clearTimers = useCallback(() => {
    if (enterTimerRef.current !== null) {
      clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    if (leaveTimerRef.current !== null) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimers();
    pinnedRef.current = null;
    openKeyRef.current = null;
    setHoveredEntry(null);
    setPinnedEntry(null);
    setOpenEntry(null);
  }, [clearTimers]);

  const scheduleCloseIfUnpinned = useCallback(() => {
    if (enterTimerRef.current !== null) {
      clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    if (pinnedRef.current !== null) return;
    if (leaveTimerRef.current !== null) {
      clearTimeout(leaveTimerRef.current);
    }
    if (leaveDelayMs <= 0) {
      openKeyRef.current = null;
      setOpenEntry(null);
      return;
    }
    leaveTimerRef.current = setTimeout(() => {
      leaveTimerRef.current = null;
      if (pinnedRef.current === null) {
        openKeyRef.current = null;
        setOpenEntry(null);
      }
    }, leaveDelayMs);
  }, [leaveDelayMs]);

  const onBeaconEnter = useCallback(
    (key: string) => {
      if (leaveTimerRef.current !== null) {
        clearTimeout(leaveTimerRef.current);
        leaveTimerRef.current = null;
      }
      setHoveredEntry({ mode: modeKey, key });
      if (enterTimerRef.current !== null) {
        clearTimeout(enterTimerRef.current);
        enterTimerRef.current = null;
      }
      if (openKeyRef.current === key || enterDelayMs <= 0) {
        openKeyRef.current = key;
        setOpenEntry({ mode: modeKey, key });
        return;
      }
      enterTimerRef.current = setTimeout(() => {
        enterTimerRef.current = null;
        openKeyRef.current = key;
        setOpenEntry({ mode: modeKey, key });
      }, enterDelayMs);
    },
    [enterDelayMs, modeKey],
  );

  const onBeaconLeave = useCallback(
    (key: string) => {
      setHoveredEntry((prev) => (prev && prev.key === key ? null : prev));
      scheduleCloseIfUnpinned();
    },
    [scheduleCloseIfUnpinned],
  );

  const onBeaconFocus = useCallback(
    (key: string) => {
      clearTimers();
      openKeyRef.current = key;
      setHoveredEntry({ mode: modeKey, key });
      setOpenEntry({ mode: modeKey, key });
    },
    [clearTimers, modeKey],
  );

  const onBeaconBlur = useCallback(() => {
    setHoveredEntry(null);
    scheduleCloseIfUnpinned();
  }, [scheduleCloseIfUnpinned]);

  const onBeaconTogglePin = useCallback(
    (key: string) => {
      clearTimers();
      if (pinnedRef.current === key) {
        pinnedRef.current = null;
        openKeyRef.current = null;
        setPinnedEntry(null);
        setOpenEntry(null);
      } else {
        pinnedRef.current = key;
        openKeyRef.current = key;
        setPinnedEntry({ mode: modeKey, key });
        setOpenEntry({ mode: modeKey, key });
      }
    },
    [clearTimers, modeKey],
  );

  const onPopoverEnter = useCallback(() => {
    if (leaveTimerRef.current !== null) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  const onPopoverLeave = useCallback(() => {
    scheduleCloseIfUnpinned();
  }, [scheduleCloseIfUnpinned]);

  const onCanvasBackgroundClick = useCallback(
    (e: ReactMouseEvent<Element>) => {
      if (isInsidePopoverOrTrigger(e.target)) return;
      dismiss();
    },
    [dismiss],
  );

  // 通过统一 ShortcutProvider 监听全局 Escape 关闭（遵循架构唯一快捷键分发守卫）
  useOptionalNavigationKey(
    (e) => {
      if (e.key === "Escape") {
        dismiss();
        return true;
      }
      return false;
    },
    openClusterKey !== null,
  );

  // 容器级 React 合成 Escape 处理（独立渲染无 ShortcutProvider 时兜底）
  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<Element>) => {
      if (e.key === "Escape" && openKeyRef.current !== null) {
        dismiss();
      }
    },
    [dismiss],
  );

  // 全局 pointerdown 外部点击关闭闭环
  useEffect(() => {
    if (!openClusterKey) return;
    const handleGlobalPointerDown = (e: PointerEvent) => {
      if (isInsidePopoverOrTrigger(e.target)) return;
      dismiss();
    };
    document.addEventListener("pointerdown", handleGlobalPointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", handleGlobalPointerDown, true);
    };
  }, [openClusterKey, dismiss]);

  useEffect(() => {
    clearTimers();
    pinnedRef.current = null;
    openKeyRef.current = null;
  }, [modeKey, clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  return {
    openClusterKey,
    hoveredKey,
    pinnedKey,
    activeCluster,
    onBeaconEnter,
    onBeaconLeave,
    onBeaconFocus,
    onBeaconBlur,
    onBeaconTogglePin,
    onPopoverEnter,
    onPopoverLeave,
    onCanvasBackgroundClick,
    onKeyDown,
    dismiss,
  };
}
