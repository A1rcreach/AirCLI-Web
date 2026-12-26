import {
  useCallback,
  useEffect,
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
} from "../runtime/perf/hudPlacement";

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
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  size: HudSize;
  viewport: HudViewport;
  insets: HudInsets;
  moved: boolean;
  latest: PerfHudPlacement;
  pendingCoords: HudPosition | null;
  rafId: number | null;
}

export interface UseFloatingHudOptions {
  readonly ref: RefObject<HTMLElement | null>;
  readonly placement: PerfHudPlacement;
  readonly onCommitPlacement: (next: PerfHudPlacement) => void;
  /** 停靠态传 false：清空行内 transform，不监听 resize 与拖拽。默认 true。 */
  readonly enabled?: boolean;
  /** 额外触发重排的依赖键（如折叠态、宽度切换）。 */
  readonly layoutKey?: unknown;
  /** 开始拖拽时的回调（如唤醒空闲降透明计时）。 */
  readonly onDragStart?: () => void;
  /** 定位完成后同步写入的 DOM dataset 键（如 hudPlaced / labPlaced）。 */
  readonly placedDatasetKey?: string;
}

/**
 * 壳层共享的零回流 60/120fps 浮窗定位与拖拽原语（PerfHudPanel / ThemeLab 共用）：
 * - pointerdown 一次性缓存元素尺寸、视口与安全边距，并同步标记 data-dragging="true"；
 * - pointermove 全程零 getBoundingClientRect / 零 getComputedStyle，仅纯算术夹逼 + rAF 合批写入 translate3d；
 * - 松手或卸载时自动撤销 rAF、清除 data-dragging 并提交最终磁吸锚点。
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

  useEffect(() => {
    const el = ref.current;
    return () => {
      const drag = dragRef.current;
      if (drag?.rafId !== null && drag?.rafId !== undefined) {
        cancelAnimationFrame(drag.rafId);
      }
      dragRef.current = null;
      if (el) delete el.dataset.dragging;
    };
  }, [ref]);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (!enabled || e.button !== 0) return;
    if ((e.target as HTMLElement).closest(HUD_DRAG_INTERACTIVE_SELECTOR)) return;
    const current = coordsRef.current;
    const size = measure();
    const viewport = readViewport();
    const insets = readInsets();

    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: current.x,
      startY: current.y,
      size,
      viewport,
      insets,
      moved: false,
      latest: anchorRef.current,
      pendingCoords: null,
      rafId: null,
    };

    const el = ref.current;
    if (el) el.dataset.dragging = "true";

    trySetPointerCapture(e.currentTarget, e.pointerId);
    onDragStart?.();
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!enabled) return;
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const rawX = drag.startX + (e.clientX - drag.startClientX);
    const rawY = drag.startY + (e.clientY - drag.startClientY);
    const snapped = snapHudPlacement(
      { x: rawX, y: rawY },
      drag.size,
      drag.viewport,
      drag.insets,
    );

    drag.moved = true;
    drag.latest = snapped.placement;
    drag.pendingCoords = { x: snapped.x, y: snapped.y };

    if (typeof requestAnimationFrame === "function") {
      if (drag.rafId === null) {
        drag.rafId = requestAnimationFrame(() => {
          const active = dragRef.current;
          if (!active) return;
          active.rafId = null;
          if (active.pendingCoords) {
            applyTransform(active.pendingCoords);
            active.pendingCoords = null;
          }
        });
      }
    } else {
      applyTransform(drag.pendingCoords);
      drag.pendingCoords = null;
    }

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
    if (drag.rafId !== null) {
      cancelAnimationFrame(drag.rafId);
      drag.rafId = null;
    }
    if (drag.pendingCoords) {
      applyTransform(drag.pendingCoords);
      drag.pendingCoords = null;
    }
    dragRef.current = null;
    const el = ref.current;
    if (el) delete el.dataset.dragging;
    tryReleasePointerCapture(e.currentTarget, e.pointerId);
    setDragging(false);
    setDragAnchor(null);
    if (drag.moved) {
      onCommitPlacement(drag.latest);
    }
  };

  const isDragging = useCallback(() => dragRef.current !== null, []);
  const getCoords = useCallback((): HudPosition => coordsRef.current, []);
  const anchor = dragAnchor ?? placement;

  return {
    dragging,
    anchor,
    place,
    isDragging,
    getCoords,
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onLostPointerCapture: endDrag,
    },
  };
}
