import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { clsx } from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";

const DRAG_THRESHOLD_PX = 6;
const EDGE_EPSILON_PX = 2;

export interface HorizontalScrollStripProps {
  readonly children: ReactNode;
  readonly className?: string;
  readonly contentClassName?: string;
  readonly ariaLabel?: string;
  readonly showArrows?: boolean;
  readonly stepPx?: number;
  readonly testId?: string;
}

interface DragState {
  pointerId: number;
  startX: number;
  startScrollLeft: number;
  dragged: boolean;
}

/**
 * L2 通用单行光学渐隐横向滚动原语（零业务依赖）：
 * - 单行隐藏原生滚动条，由 ResizeObserver + scroll 实时计算左右边界渐隐遮罩；
 * - 悬停垂直滚轮（|deltaY| > |deltaX|）在存在可滚余量时平滑映射为横向滚动，到尽头自然交还外层页面滚动；
 * - 支持指针轻触/拖拽横向滑动（6px 拖拽阈值，不误拦截子胶囊点击，拖出容器外松手自动定时复位点击抑制）；
 * - 可滚动侧悬停时轻柔浮现极细 < / > 微调箭头。
 */
export function HorizontalScrollStrip({
  children,
  className,
  contentClassName,
  ariaLabel,
  showArrows = true,
  stepPx = 180,
  testId,
}: HorizontalScrollStripProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressNextClickRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const clearSuppressTimer = useCallback(() => {
    if (suppressTimerRef.current !== null) {
      clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
  }, []);

  const syncEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= EDGE_EPSILON_PX) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > EDGE_EPSILON_PX);
    setCanScrollRight(el.scrollLeft < maxScroll - EDGE_EPSILON_PX);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    syncEdges();

    const handleScroll = () => syncEdges();
    const handleWheel = (e: WheelEvent) => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= EDGE_EPSILON_PX) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
        const canConsumeRight = e.deltaY > 0 && el.scrollLeft < maxScroll - EDGE_EPSILON_PX;
        const canConsumeLeft = e.deltaY < 0 && el.scrollLeft > EDGE_EPSILON_PX;
        if (!canConsumeRight && !canConsumeLeft) return;
        e.preventDefault();
        el.scrollLeft += e.deltaY;
        syncEdges();
      }
    };

    el.addEventListener("scroll", handleScroll, { passive: true });
    el.addEventListener("wheel", handleWheel, { passive: false });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(syncEdges);
      ro.observe(el);
    }

    return () => {
      el.removeEventListener("scroll", handleScroll);
      el.removeEventListener("wheel", handleWheel);
      ro?.disconnect();
    };
  }, [syncEdges]);

  useEffect(() => {
    syncEdges();
  }, [children, syncEdges]);

  useEffect(() => clearSuppressTimer, [clearSuppressTimer]);

  const scrollByStep = (delta: number) => {
    const el = trackRef.current;
    if (!el) return;
    if (typeof el.scrollBy === "function") {
      el.scrollBy({ left: delta, behavior: "smooth" });
    } else {
      el.scrollLeft += delta;
    }
    syncEdges();
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = trackRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + EDGE_EPSILON_PX) return;
    clearSuppressTimer();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      dragged: false,
    };
    suppressNextClickRef.current = false;
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = trackRef.current;
    if (!drag || !el || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    if (!drag.dragged && Math.abs(dx) >= DRAG_THRESHOLD_PX) {
      drag.dragged = true;
      setIsDragging(true);
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        // 忽略合成事件 pointerCapture 异常
      }
    }
    if (drag.dragged) {
      el.scrollLeft = drag.startScrollLeft - dx;
      syncEdges();
    }
  };

  const endPointerDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = trackRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (drag.dragged) {
      suppressNextClickRef.current = true;
      clearSuppressTimer();
      suppressTimerRef.current = setTimeout(() => {
        suppressTimerRef.current = null;
        suppressNextClickRef.current = false;
      }, 0);
      setIsDragging(false);
      if (el && typeof el.hasPointerCapture === "function" && el.hasPointerCapture(e.pointerId)) {
        el.releasePointerCapture(e.pointerId);
      }
    }
  };

  const onClickCapture = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressNextClickRef.current) return;
    clearSuppressTimer();
    suppressNextClickRef.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      data-testid={testId}
      data-part="horizontal-scroll-strip"
      className={clsx("group/strip relative flex min-w-0 items-center", className)}
    >
      <div
        ref={trackRef}
        role={ariaLabel ? "region" : undefined}
        aria-label={ariaLabel}
        data-part="horizontal-scroll-track"
        data-fade-left={canScrollLeft ? "true" : "false"}
        data-fade-right={canScrollRight ? "true" : "false"}
        data-dragging={isDragging ? "true" : "false"}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointerDrag}
        onPointerCancel={endPointerDrag}
        onLostPointerCapture={endPointerDrag}
        onClickCapture={onClickCapture}
        className={clsx(
          "ac-scroll-strip-track flex min-w-0 flex-1 flex-nowrap items-center overflow-x-auto select-none",
          isDragging && "cursor-grabbing",
          contentClassName,
        )}
      >
        {children}
      </div>

      {showArrows && canScrollLeft ? (
        <button
          type="button"
          data-scroll-arrow="left"
          aria-label="Scroll left"
          onClick={() => scrollByStep(-stepPx)}
          className="pointer-events-auto absolute top-1/2 left-0.5 z-10 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-full border border-(--card-border) bg-(--card-bg) text-fg-secondary opacity-0 shadow-xs backdrop-blur-(--surface-blur) transition-opacity duration-fast hover:text-fg focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent group-hover/strip:opacity-100"
        >
          <ChevronLeft aria-hidden className="size-3" strokeWidth={2} />
        </button>
      ) : null}

      {showArrows && canScrollRight ? (
        <button
          type="button"
          data-scroll-arrow="right"
          aria-label="Scroll right"
          onClick={() => scrollByStep(stepPx)}
          className="pointer-events-auto absolute top-1/2 right-0.5 z-10 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-full border border-(--card-border) bg-(--card-bg) text-fg-secondary opacity-0 shadow-xs backdrop-blur-(--surface-blur) transition-opacity duration-fast hover:text-fg focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent group-hover/strip:opacity-100"
        >
          <ChevronRight aria-hidden className="size-3" strokeWidth={2} />
        </button>
      ) : null}
    </div>
  );
}
