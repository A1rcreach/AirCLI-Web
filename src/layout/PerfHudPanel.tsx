import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { clsx } from "clsx";
import { Activity, Download, GripHorizontal, Maximize2, Minimize2, X } from "lucide-react";
import { useI18n } from "../i18n/i18n-context";
import { useToast } from "../components/base/toast-context";
import { updatePerfPrefs, usePerfPrefs } from "../primitive/perf/prefs";
import { usePerfController, usePerfSnapshot } from "../primitive/perf/perf-context";
import {
  anchorEdges,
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
/** 空闲多久后温和降低不透明度 */
const IDLE_DELAY_MS = 3000;
/** 拖拽手柄内的交互子元素不触发拖拽 */
const INTERACTIVE_SELECTOR = "button, a, input, select, textarea, [role='button']";

function fpsTone(fps: number | null): "good" | "warn" | "bad" | "idle" {
  if (fps === null) return "idle";
  if (fps >= 50) return "good";
  if (fps >= 42) return "warn";
  return "bad";
}

function downloadJson(filename: string, json: string): void {
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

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

/**
 * 轨 A 性能观测浮窗主体（纯只读观测者，data-perf-observer="pure"）：
 * - 合成层 translate3d 零 Layout 自由拖拽，直接写 DOM transform，仅在锚点类型/边角跳变或松手时提交 React state / 持久化；
 * - 距安全边距 ≤20px 触发实时边缘/角落弱磁吸，并渲染克制的令牌色磁吸边线提示；
 * - 三态归一化比例锚点（corner / edge / free）+ ResizeObserver 自动重钳制，首帧定位前隐藏防飞入闪烁；
 * - 可折叠为单行 FPS + 质量档位迷你徽章；空闲数秒后轻微降透明，悬停 / 聚焦 / 拖拽时恢复；
 * - 只读取只读快照，绝不启停或反向控制轨 B 质量调节器。
 */
export function PerfHudPanel() {
  const { t } = useI18n();
  const toast = useToast();
  const controller = usePerfController();
  const snap = usePerfSnapshot();
  const { hudPlacement, hudMinimized } = usePerfPrefs();

  const rootRef = useRef<HTMLElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const coordsRef = useRef<HudPosition>({ x: 0, y: 0 });
  const anchorRef = useRef<PerfHudPlacement>(hudPlacement);

  const [placed, setPlaced] = useState(false);
  const [anchor, setAnchor] = useState<PerfHudPlacement>(hudPlacement);
  const [dragging, setDragging] = useState(false);
  const [idle, setIdle] = useState(false);

  const measure = useCallback((): HudSize => {
    const rect = rootRef.current?.getBoundingClientRect();
    return { width: rect?.width ?? 0, height: rect?.height ?? 0 };
  }, []);

  const applyTransform = useCallback((coords: HudPosition) => {
    coordsRef.current = coords;
    const el = rootRef.current;
    if (el) el.style.transform = toTransform(coords);
  }, []);

  // 持久化锚点、折叠态、视口缩放或面板自身尺寸变化时重新解析坐标（首帧完成前隐藏，避免从 (0,0) 闪入）
  useLayoutEffect(() => {
    const place = () => {
      if (dragRef.current) return;
      const coords = resolveHudPlacement(hudPlacement, measure(), readViewport(), readInsets());
      applyTransform(coords);
      if (!isSameAnchorKind(anchorRef.current, hudPlacement)) {
        anchorRef.current = hudPlacement;
        setAnchor(hudPlacement);
      } else {
        anchorRef.current = hudPlacement;
      }
      setPlaced(true);
    };

    place();
    window.addEventListener("resize", place);
    const el = rootRef.current;
    const observer = typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(place) : null;
    if (observer && el) observer.observe(el);

    return () => {
      window.removeEventListener("resize", place);
      observer?.disconnect();
    };
  }, [applyTransform, hudPlacement, hudMinimized, measure]);

  const clearIdleTimer = () => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  };

  const wake = useCallback(() => {
    clearIdleTimer();
    setIdle(false);
  }, []);

  // 仅键盘可见焦点阻止空闲降透明；鼠标点击后残留的焦点不算
  const scheduleIdle = useCallback(() => {
    clearIdleTimer();
    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      const root = rootRef.current;
      if (dragRef.current || root?.matches(":hover") || root?.querySelector(":focus-visible")) return;
      setIdle(true);
    }, IDLE_DELAY_MS);
  }, []);

  useEffect(() => {
    scheduleIdle();
    return clearIdleTimer;
  }, [scheduleIdle]);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest(INTERACTIVE_SELECTOR)) return;
    const current = coordsRef.current;
    dragRef.current = {
      pointerId: e.pointerId,
      offsetX: e.clientX - current.x,
      offsetY: e.clientY - current.y,
      moved: false,
      latest: anchorRef.current,
    };
    trySetPointerCapture(e.currentTarget, e.pointerId);
    wake();
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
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
      setAnchor(snapped.placement);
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
    if (drag.moved) {
      updatePerfPrefs({ hudPlacement: drag.latest });
    }
  };

  const setMinimized = (minimized: boolean) => {
    updatePerfPrefs({ hudMinimized: minimized });
  };

  const onExport = () => {
    const json = controller.exportSnapshotJson();
    downloadJson(`aircli-perf-${Date.now()}.json`, json);
    toast({ tone: "success", title: t("perf.export.done") });
  };

  const tone = fpsTone(snap.fps.currentFps);
  const dotClass =
    tone === "good"
      ? "bg-state-success"
      : tone === "warn"
        ? "bg-state-warning"
        : tone === "bad"
          ? "bg-state-danger"
          : "bg-fg-tertiary";

  const fpsLabel = snap.fps.currentFps !== null ? `${snap.fps.currentFps} FPS` : "-- FPS";
  const quality = snap.material.qualityLevel;
  const suspended = snap.material.shaderSuspended;

  const iconButton =
    "inline-flex size-6 items-center justify-center rounded-md text-fg-tertiary transition-colors hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-focus";
  const snapEdges = dragging ? anchorEdges(anchor) : null;

  return (
    <aside
      ref={rootRef}
      aria-label={t("perf.hud.title")}
      data-perf-hud=""
      data-perf-hud-panel=""
      data-perf-observer="pure"
      data-surface="overlay"
      data-hud-mode={hudMinimized ? "badge" : "panel"}
      data-hud-placed={placed ? "true" : undefined}
      data-hud-anchor={anchor.kind}
      data-hud-corner={anchor.kind === "corner" ? anchor.corner : undefined}
      data-hud-edge={anchor.kind === "edge" ? anchor.edge : undefined}
      data-hud-dragging={dragging ? "true" : undefined}
      data-hud-idle={idle && !dragging ? "true" : undefined}
      onPointerEnter={wake}
      onPointerLeave={scheduleIdle}
      onFocusCapture={wake}
      onBlurCapture={scheduleIdle}
      className={clsx(
        "fixed top-0 left-0 z-(--z-popover) select-none rounded-xl border border-transparent material-overlay text-xs text-fg transition-opacity duration-fast ease-out will-change-transform",
        !placed && "pointer-events-none opacity-0 transition-none",
        "data-[hud-dragging=true]:cursor-grabbing",
        "data-[hud-idle=true]:opacity-[0.72] hover:opacity-100 focus-within:opacity-100",
        hudMinimized ? "rounded-full px-2.5 py-1" : "w-72 px-3 py-2.5",
      )}
    >
      {snapEdges?.top ? <span aria-hidden data-hud-snap-indicator="top" className="pointer-events-none absolute top-0 inset-x-3 h-0.5 rounded-full bg-accent/80" /> : null}
      {snapEdges?.bottom ? <span aria-hidden data-hud-snap-indicator="bottom" className="pointer-events-none absolute bottom-0 inset-x-3 h-0.5 rounded-full bg-accent/80" /> : null}
      {snapEdges?.left ? <span aria-hidden data-hud-snap-indicator="left" className="pointer-events-none absolute left-0 inset-y-2.5 w-0.5 rounded-full bg-accent/80" /> : null}
      {snapEdges?.right ? <span aria-hidden data-hud-snap-indicator="right" className="pointer-events-none absolute right-0 inset-y-2.5 w-0.5 rounded-full bg-accent/80" /> : null}
      <div
        data-hud-drag-handle=""
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest(INTERACTIVE_SELECTOR)) return;
          setMinimized(!hudMinimized);
        }}
        title={t("perf.hud.dragHint")}
        className={clsx("flex touch-none items-center justify-between gap-2", dragging ? "cursor-grabbing" : "cursor-grab")}
      >
        <div className="flex items-center gap-1.5 whitespace-nowrap font-mono">
          {hudMinimized ? null : <GripHorizontal aria-hidden className="size-3.5 text-fg-tertiary" />}
          <span aria-hidden className={clsx("size-2 shrink-0 rounded-full", dotClass)} />
          {hudMinimized ? null : <Activity aria-hidden className="size-3.5 text-fg-tertiary" />}
          <span className="shrink-0 font-semibold tabular-nums">{fpsLabel}</span>
          <span
            data-hud-quality={quality}
            className={clsx(
              "rounded-sm px-1.5 py-0.5 text-2xs font-medium",
              suspended ? "bg-state-danger/15 text-state-danger" : "bg-elevated text-fg-secondary",
            )}
          >
            Q·{quality}
            {suspended ? " ⏸" : ""}
          </span>
          {hudMinimized ? null : (
            <span className="rounded-sm bg-elevated px-1.5 py-0.5 text-2xs font-medium text-fg-secondary">
              T{snap.material.materialTier}/T{snap.material.capabilityMaxTier}
              {snap.material.degraded ? " ↓" : ""}
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label={hudMinimized ? t("perf.hud.expand") : t("perf.hud.minimize")}
            aria-expanded={!hudMinimized}
            onClick={() => setMinimized(!hudMinimized)}
            className={iconButton}
          >
            {hudMinimized ? <Maximize2 aria-hidden className="size-3.5" /> : <Minimize2 aria-hidden className="size-3.5" />}
          </button>
          <button
            type="button"
            aria-label={t("perf.hud.close")}
            onClick={() => controller.setHudEnabled(false)}
            className={iconButton}
          >
            <X aria-hidden className="size-3.5" />
          </button>
        </div>
      </div>

      {hudMinimized ? null : (
        <div className="mt-2 flex flex-col gap-2 border-t border-line-subtle pt-2">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-2xs">
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">{t("perf.hud.quality")}</dt>
              <dd className="text-fg" data-hud-quality-detail={quality}>
                {quality}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">{t("perf.hud.shader")}</dt>
              <dd className={suspended ? "text-state-danger" : "text-fg"} data-hud-suspended={suspended ? "true" : "false"}>
                {suspended ? t("perf.hud.shaderSuspended") : t("perf.hud.shaderActive")}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">Drops</dt>
              <dd className="tabular-nums text-fg">{snap.fps.frameDrops}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">LongTask</dt>
              <dd className="tabular-nums text-fg">
                {snap.fps.longTaskCount}
                {snap.fps.maxLongTaskMs > 0 ? ` (${snap.fps.maxLongTaskMs}ms)` : ""}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">LCP</dt>
              <dd className="tabular-nums text-fg">
                {snap.webVitals.lcpMs !== null ? `${snap.webVitals.lcpMs}ms` : "--"}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">CLS</dt>
              <dd className="tabular-nums text-fg">
                {snap.webVitals.cls !== null ? snap.webVitals.cls.toFixed(3) : "--"}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">INP</dt>
              <dd className="tabular-nums text-fg">
                {snap.webVitals.inpMs !== null ? `${snap.webVitals.inpMs}ms` : "--"}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">Cache</dt>
              <dd className="tabular-nums text-fg">
                {snap.queries.cacheHitRate !== null ? `${snap.queries.cacheHitRate}%` : "--"}
              </dd>
            </div>
            <div className="col-span-2 flex items-center justify-between">
              <dt className="text-fg-tertiary">Req p50/p95/p99</dt>
              <dd className="tabular-nums text-fg">
                {snap.queries.p50DurationMs !== null ? `${snap.queries.p50DurationMs}` : "--"}/
                {snap.queries.p95DurationMs !== null ? `${snap.queries.p95DurationMs}` : "--"}/
                {snap.queries.p99DurationMs !== null ? `${snap.queries.p99DurationMs}ms` : "--"}
              </dd>
            </div>
          </dl>

          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            <span className="truncate font-mono text-2xs text-fg-tertiary">
              {snap.material.renderStrategy} · {snap.material.theme}
            </span>
            <button
              type="button"
              onClick={onExport}
              className="inline-flex items-center gap-1 rounded-md border border-line-subtle bg-surface/80 px-2 py-1 text-2xs font-medium text-fg-secondary transition-colors hover:bg-hover hover:text-fg"
            >
              <Download aria-hidden className="size-3" />
              {t("perf.hud.export")}
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
