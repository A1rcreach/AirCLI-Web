import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type HTMLAttributes } from "react";
import { clsx } from "clsx";
import { scrollRestorationProps } from "../navigation";

interface ScrollRegionContextValue {
  readonly scrolled: boolean;
}

const ScrollRegionContext = createContext<ScrollRegionContextValue>({ scrolled: false });

/** 读取最近外层 ScrollRegion 是否已离开顶部（scrollTop > 1），仅在布尔值翻转时触发更新。 */
export function useScrollRegionScrolled(): boolean {
  return useContext(ScrollRegionContext).scrolled;
}

interface ScrollRegionProps extends HTMLAttributes<HTMLDivElement> {
  /** 给了 label，区域就是可聚焦的 landmark（role=region），键盘可直接滚动 */
  label?: string;
  axis?: "y" | "x" | "both";
  /** 路由器按此 id 缓存并恢复滚动位置（列表类区域保持原位） */
  restorationId?: string;
}

/**
 * 独立滚动区：app-shell 里唯一允许滚动的地方。
 * min-h-0 + overflow-auto 防止被内容撑开；overscroll-contain 防止滚动链传到外层；
 * scrollbar-gutter: stable 防止滚动条出现时内容跳动；顶部/底部有渐隐边，提示还有内容。
 * 尺寸由 ResizeObserver 缓存，滚动仅在 rAF 内读取 scrollTop，避免每次滚动同步读取 clientHeight/scrollHeight 引发强制回流。
 */
export function ScrollRegion({ label, axis = "y", restorationId, className, children, ...rest }: ScrollRegionProps) {
  const ref = useRef<HTMLDivElement>(null);
  const metricsRef = useRef({ maxScroll: 0 });
  const rafRef = useRef(0);
  const [edges, setEdges] = useState({ top: true, bottom: true });

  const updateEdges = useCallback((scrollTop: number, maxScroll: number) => {
    const top = scrollTop <= 1;
    const bottom = scrollTop >= maxScroll - 1;
    setEdges((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  }, []);

  const measureGeometry = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    metricsRef.current.maxScroll = maxScroll;
    updateEdges(el.scrollTop, maxScroll);
  }, [updateEdges]);

  const handleScroll = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const el = ref.current;
      if (!el) return;
      updateEdges(el.scrollTop, metricsRef.current.maxScroll);
    });
  }, [updateEdges]);

  useEffect(() => {
    measureGeometry();
    const el = ref.current;
    if (!el) return;
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(measureGeometry) : null;
    if (observer) {
      observer.observe(el);
      if (el.firstElementChild) observer.observe(el.firstElementChild);
    }
    return () => {
      observer?.disconnect();
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [measureGeometry]);

  const scrollContext = useMemo<ScrollRegionContextValue>(
    () => ({ scrolled: !edges.top }),
    [edges.top],
  );

  return (
    <ScrollRegionContext.Provider value={scrollContext}>
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <div
          ref={ref}
          role={label ? "region" : undefined}
          aria-label={label}
          tabIndex={label ? 0 : undefined}
          data-scroll-region=""
          {...scrollRestorationProps(restorationId)}
          data-at-top={edges.top}
          data-at-bottom={edges.bottom}
          onScroll={handleScroll}
          className={clsx(
            "min-h-0 min-w-0 flex-1 overscroll-contain [scrollbar-gutter:stable] focus-visible:shadow-[inset_0_0_0_2px_var(--color-focus)]",
            axis === "y" && "overflow-y-auto overflow-x-hidden",
            axis === "x" && "overflow-x-auto overflow-y-hidden",
            axis === "both" && "overflow-auto",
            className,
          )}
          {...rest}
        >
          {children}
        </div>
        <div aria-hidden className={clsx("pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-(--scroll-fade,var(--color-bg-page)) to-transparent transition-opacity duration-normal", edges.top ? "opacity-0" : "opacity-100")} />
        <div aria-hidden className={clsx("pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-(--scroll-fade,var(--color-bg-page)) to-transparent transition-opacity duration-normal", edges.bottom ? "opacity-0" : "opacity-100")} />
      </div>
    </ScrollRegionContext.Provider>
  );
}
