import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import {
  isSameAnchorKind,
  parseHudPlacement,
  resolveHudPlacement,
  snapHudPlacement,
  type HudInsets,
  type HudPosition,
  type HudSize,
  type PerfHudPlacement,
} from "../../primitive/perf/hudPlacement";
import { createStorageStore, jsonCodec, STORAGE_KEYS } from "../../primitive/storage";

/**
 * 复用性能观测浮窗的拖拽定位内核（hudPlacement 纯函数：三态锚点、弱磁吸、视口重钳制）。
 * 与性能浮窗不同，这里的锚点只存在本面板自己的本地存储键里，不读写性能偏好。
 */
const EDGE_GAP = 12;
export const HUD_DRAG_INTERACTIVE_SELECTOR = "button, a, input, select, textarea, [role='button']";

function readCssPx(name: string): number {
  const value = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(value) ? value : 0;
}

function readInsets(): HudInsets {
  return {
    top: readCssPx("--layout-header-height") + EDGE_GAP,
    bottom: readCssPx("--layout-statusbar-height") + EDGE_GAP,
    left: EDGE_GAP,
    right: EDGE_GAP,
  };
}

const placementStore = createStorageStore<PerfHudPlacement>({
  key: STORAGE_KEYS.themeLabPlacement,
  fallback: { kind: "corner", corner: "bottom-left" },
  codec: jsonCodec<PerfHudPlacement>({ validate: (v) => (v && typeof v === "object" ? parseHudPlacement(v) : undefined) }),
});

interface DragState {
  pointerId: number;
  offsetX: number;
  offsetY: number;
  moved: boolean;
  latest: PerfHudPlacement;
}

export function useHudDrag(ref: RefObject<HTMLElement | null>) {
  const [placement, setPlacement] = useState<PerfHudPlacement>(() => placementStore.get());
  const [anchor, setAnchor] = useState<PerfHudPlacement>(placement);
  const [placed, setPlaced] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<DragState | null>(null);
  const coordsRef = useRef<HudPosition>({ x: 0, y: 0 });
  const anchorRef = useRef<PerfHudPlacement>(placement);

  const place = useCallback(() => {
    const el = ref.current;
    if (!el || dragRef.current) return;
    const rect = el.getBoundingClientRect();
    const size: HudSize = { width: rect.width, height: rect.height };
    const coords = resolveHudPlacement(placement, size, { width: window.innerWidth, height: window.innerHeight }, readInsets());
    coordsRef.current = coords;
    el.style.transform = `translate3d(${coords.x}px, ${coords.y}px, 0)`;
    setPlaced(true);
  }, [ref, placement]);

  useLayoutEffect(() => {
    place();
    window.addEventListener("resize", place);
    const el = ref.current;
    const observer = typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(place) : null;
    if (observer && el) observer.observe(el);
    return () => {
      window.removeEventListener("resize", place);
      observer?.disconnect();
    };
  }, [place, ref, placement]);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest(HUD_DRAG_INTERACTIVE_SELECTOR)) return;
    const current = coordsRef.current;
    dragRef.current = { pointerId: e.pointerId, offsetX: e.clientX - current.x, offsetY: e.clientY - current.y, moved: false, latest: anchorRef.current };
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* 忽略失效指针 */
    }
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const el = ref.current;
    if (!drag || !el || drag.pointerId !== e.pointerId) return;
    const rect = el.getBoundingClientRect();
    const snapped = snapHudPlacement(
      { x: e.clientX - drag.offsetX, y: e.clientY - drag.offsetY },
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight },
      readInsets(),
    );
    drag.moved = true;
    drag.latest = snapped.placement;
    coordsRef.current = { x: snapped.x, y: snapped.y };
    el.style.transform = `translate3d(${snapped.x}px, ${snapped.y}px, 0)`;
    if (!isSameAnchorKind(anchorRef.current, snapped.placement)) {
      anchorRef.current = snapped.placement;
      setAnchor(snapped.placement);
    }
  };

  const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (drag.moved) {
      setPlacement(drag.latest);
      placementStore.set(drag.latest);
    }
  };

  return { placed, dragging, anchor, place, handleProps: { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag } };
}
