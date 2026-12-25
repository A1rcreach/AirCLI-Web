import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  isSameAnchorKind,
  resolveHudPlacement,
  snapHudPlacement,
  type HudInsets,
  type HudPosition,
  type HudSize,
  type HudViewport,
  type PerfHudPlacement,
} from "../primitive/perf/hudPlacement";

/** 视口四边与壳层之间的额外留白 */
const EDGE_GAP = 12;
/** 拖拽手柄内的交互子元素不触发拖拽 */
export const HUD_DRAG_INTERACTIVE_SELECTOR = "button, a, input, select, textarea, [role='button']";

function readCssPx(name: string): number {
  const value = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(value) ? value : 0;
}

function readViewport(): HudViewport {
  return { width: window.innerWidth, height: window.innerHeight };
}

/** 安全边距：上避让页头、下避让状态栏，四边统一留白 */
function readInsets(): HudInsets {
  return {
    top: readCssPx("--layout-header-height") + EDGE_GAP,
    bottom: readCssPx("--layout-statusbar-height") + EDGE_GAP,
    left: EDGE_GAP,
    right: EDGE_GAP,
  };
}

function toTransform(pos: HudPosition): string {
  return `translate3d(${pos.x}px, ${pos.y}px, 0)`;
}

function trySetPointerCapture(target: HTMLElement, pointerId: number): void {
  if (typeof target.setPointerCapture !== "function") return;
  try {
    target.setPointerCapture(pointerId);
  } catch {
    // 合成事件或已失效指针可能抛 NotFoundError；忽略以保证拖拽状态机不中断
  }
}

function tryReleasePointerCapture(target: HTMLElement, pointerId: number): void {
  if (typeof target.hasPointerCapture === "function" && target.hasPointerCapture(pointerId)) {
    target.releasePointerCapture(pointerId);
  }
}

interface DragState {
  pointerId: number;
  offsetX: number;
  offsetY: number;
  moved: boolean;
  latest: PerfHudPlacement;
}

export interface UseFloatingHudOptions {
  readonly ref: RefObject<HTMLElement | null>;
  readonly placement: PerfHudPlacement;
  readonly onCommitPlacement: (next: PerfHudPlacement) => void;
  /** 停靠态传 false：清空行内 transform，不监听 resize 与拖拽。默认 true。 */
  readonly enabled?: boolean;
  /** 额外触发重排的依赖键（如折叠态切换）。 */
  readonly layoutKey?: unknown;
  /** 开始拖拽时的回调（如唤醒空闲降透明计时）。 */
  readonly onDragStart?: () => void;
  /** 定位完成后同步写入的 DOM dataset 键（如 hudPlaced / labPlaced）。 */
  readonly placedDatasetKey?: string;
}

/**
 * 壳层共享的浮窗定位与拖拽原语（PerfHudPanel / ThemeLab 共用）：
 * - 基于 hudPlacement 纯函数完成三态锚点解析、边缘/角落弱磁吸与视口重钳制；
 * - 定位仅同步更新 DOM transform 与 dataset 标记，避免在 effect 中触发多余 setState；
 * - enabled=false 时自动清空行内 transform，支持浮窗与侧边停靠无残留切换。
 */
export function useFloatingHud({
  ref,
  placement,
  onCommitPlacement,
  enabled = true,
  layoutKey,
  onDragStart,
  placedDatasetKey,
}: UseFloatingHudOptions) {
  const [dragAnchor, setDragAnchor] = useState<PerfHudPlacement | null>(null);
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef<DragState | null>(null);
  const coordsRef = useRef<HudPosition>({ x: 0, y: 0 });
  const anchorRef = useRef<PerfHudPlacement>(placement);

  const measure = useCallback((): HudSize => {
    const rect = ref.current?.getBoundingClientRect();
    return { width: rect?.width ?? 0, height: rect?.height ?? 0 };
  }, [ref]);

  const applyTransform = useCallback(
    (coords: HudPosition) => {
      coordsRef.current = coords;
      const el = ref.current;
      if (el) el.style.transform = toTransform(coords);
    },
    [ref],
  );

  const place = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (!enabled) {
      el.style.removeProperty("transform");
      if (placedDatasetKey) el.dataset[placedDatasetKey] = "true";
      return;
    }
    if (dragRef.current) return;
    const coords = resolveHudPlacement(placement, measure(), readViewport(), readInsets());
    applyTransform(coords);
    anchorRef.current = placement;
    if (placedDatasetKey) el.dataset[placedDatasetKey] = "true";
  }, [applyTransform, enabled, measure, placedDatasetKey, placement, ref]);

  useLayoutEffect(() => {
    place();
    if (!enabled) return;
    window.addEventListener("resize", place);
    const el = ref.current;
    const observer = typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(place) : null;
    if (observer && el) observer.observe(el);
    return () => {
      window.removeEventListener("resize", place);
      observer?.disconnect();
    };
  }, [enabled, layoutKey, place, ref]);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (!enabled || e.button !== 0) return;
    if ((e.target as HTMLElement).closest(HUD_DRAG_INTERACTIVE_SELECTOR)) return;
    const current = coordsRef.current;
    dragRef.current = {
      pointerId: e.pointerId,
      offsetX: e.clientX - current.x,
      offsetY: e.clientY - current.y,
      moved: false,
      latest: anchorRef.current,
    };
    trySetPointerCapture(e.currentTarget, e.pointerId);
    onDragStart?.();
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!enabled) return;
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const snapped = snapHudPlacement(
      { x: e.clientX - drag.offsetX, y: e.clientY - drag.offsetY },
      measure(),
      readViewport(),
      readInsets(),
    );
    drag.moved = true;
    drag.latest = snapped.placement;
    applyTransform({ x: snapped.x, y: snapped.y });
    if (!isSameAnchorKind(anchorRef.current, snapped.placement)) {
      anchorRef.current = snapped.placement;
      setDragAnchor(snapped.placement);
    } else {
      anchorRef.current = snapped.placement;
    }
  };

  const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    tryReleasePointerCapture(e.currentTarget, e.pointerId);
    setDragging(false);
    setDragAnchor(null);
    if (drag.moved) {
      onCommitPlacement(drag.latest);
    }
  };

  const isDragging = useCallback(() => dragRef.current !== null, []);
  const anchor = dragAnchor ?? placement;

  return {
    dragging,
    anchor,
    place,
    isDragging,
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    },
  };
}
