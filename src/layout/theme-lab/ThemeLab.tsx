import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { clsx } from "clsx";
import { Sparkles } from "lucide-react";
import { useAdminVisible } from "../../access";
import { I18nContext } from "../../i18n/i18n-context";
import { DEFAULT_THEME } from "../../theme/theme";
import { useOptionalTheme } from "../../theme/theme-context";
import type { ThemeName } from "../../theme/types";
import { ContrastPanel } from "./ContrastPanel";
import { PresetsPanel } from "./PresetsPanel";
import { ThemeLabHeader } from "./ThemeLabHeader";
import { TokenGroupList } from "./TokenGroupList";
import { applyThemeStudioNow, overridesForTheme } from "./studio-store";
import {
  STUDIO_MAX_WIDTH,
  STUDIO_MIN_WIDTH,
  clampStudioWidth,
  useThemeLabController,
  useThemeStudioState,
} from "./useThemeLabController";
import "./theme-studio.css";

interface ResizeDragState {
  pointerId: number;
  startClientX: number;
  startWidth: number;
  maxWidth: number;
  startX: number;
  startY: number;
  latestWidth: number;
  pendingWidth: number | null;
  rafId: number | null;
}

function ThemeStudioPanel({ onClose }: { readonly onClose: () => void }) {
  const rootRef = useRef<HTMLElement>(null);
  const resizeRef = useRef<ResizeDragState | null>(null);
  const ctrl = useThemeLabController(rootRef);
  const { isFloating, uiPrefs, activeTab, isZh, panelWidth } = ctrl;

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    el.style.setProperty("--studio-panel-width", `${panelWidth}px`);
  }, [panelWidth]);

  useEffect(() => {
    const el = rootRef.current;
    return () => {
      const state = resizeRef.current;
      if (state?.rafId !== null && state?.rafId !== undefined) {
        cancelAnimationFrame(state.rafId);
      }
      resizeRef.current = null;
      if (el) delete el.dataset.resizing;
    };
  }, []);

  const applyLiveWidth = (nextWidth: number, state: ResizeDragState) => {
    const el = rootRef.current;
    if (!el) return;
    el.style.setProperty("--studio-panel-width", `${nextWidth}px`);
    if (isFloating) {
      const delta = nextWidth - state.startWidth;
      const nextX = Math.max(12, state.startX - delta);
      el.style.transform = `translate3d(${nextX}px, ${state.startY}px, 0)`;
    }
  };

  useEffect(() => {
    const el = rootRef.current;
    return () => {
      const state = resizeRef.current;
      if (state?.rafId !== null && state?.rafId !== undefined) {
        cancelAnimationFrame(state.rafId);
      }
      resizeRef.current = null;
      if (el) delete el.dataset.resizing;
    };
  }, []);

  const onResizePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = rootRef.current;
    if (!el) return;
    const rectWidth = el.getBoundingClientRect().width || panelWidth;
    const coords = ctrl.drag.getCoords();
    const maxWidth = Math.max(
      STUDIO_MIN_WIDTH,
      Math.min(STUDIO_MAX_WIDTH, window.innerWidth - 24),
    );

    resizeRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startWidth: rectWidth,
      maxWidth,
      startX: coords.x,
      startY: coords.y,
      latestWidth: clampStudioWidth(rectWidth),
      pendingWidth: null,
      rafId: null,
    };
    el.dataset.resizing = "true";
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // 忽略合成指针捕获异常
    }
  };

  const onResizePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = resizeRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const rawWidth = state.startWidth - (e.clientX - state.startClientX);
    const clamped = Math.max(STUDIO_MIN_WIDTH, Math.min(state.maxWidth, Math.round(rawWidth)));
    state.latestWidth = clamped;
    state.pendingWidth = clamped;

    if (typeof requestAnimationFrame === "function") {
      if (state.rafId === null) {
        state.rafId = requestAnimationFrame(() => {
          const active = resizeRef.current;
          if (!active) return;
          active.rafId = null;
          if (active.pendingWidth !== null) {
            applyLiveWidth(active.pendingWidth, active);
            active.pendingWidth = null;
          }
        });
      }
    } else {
      applyLiveWidth(clamped, state);
      state.pendingWidth = null;
    }
  };

  const endResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = resizeRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    if (state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    if (state.pendingWidth !== null) {
      applyLiveWidth(state.pendingWidth, state);
      state.pendingWidth = null;
    }
    resizeRef.current = null;
    const el = rootRef.current;
    if (el) delete el.dataset.resizing;
    if (
      typeof e.currentTarget.hasPointerCapture === "function" &&
      e.currentTarget.hasPointerCapture(e.pointerId)
    ) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    ctrl.updateUiPrefs({ panelWidth: clampStudioWidth(state.latestWidth) });
  };

  return (
    <aside
      ref={rootRef}
      aria-label={isZh ? "主题实验工作台" : "Theme Studio"}
      data-theme-lab=""
      data-studio-dock={uiPrefs.dockMode}
      data-lab-placed={isFloating ? undefined : "true"}
      className={clsx(
        "theme-studio-shell fixed z-(--z-float) flex flex-col text-xs will-change-transform",
        isFloating
          ? "top-0 left-0 max-w-[calc(100vw-24px)] rounded-2xl"
          : "top-14 right-3 bottom-9 max-w-[calc(100vw-24px)] rounded-2xl",
        isFloating && !uiPrefs.collapsed && "max-h-[min(84dvh,760px)]",
        uiPrefs.collapsed && "bottom-auto max-h-none",
      )}
    >
      {/* 左缘零回流宽度拖拽手柄（420px – 620px） */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={isZh ? "调整主题工作台宽度" : "Resize Theme Studio width"}
        aria-valuemin={STUDIO_MIN_WIDTH}
        aria-valuemax={STUDIO_MAX_WIDTH}
        aria-valuenow={panelWidth}
        data-studio-resize-handle=""
        onPointerDown={onResizePointerDown}
        onPointerMove={onResizePointerMove}
        onPointerUp={endResize}
        onPointerCancel={endResize}
        onLostPointerCapture={endResize}
        className="studio-resize-handle absolute top-3 bottom-3 -left-1 z-10 w-2 cursor-ew-resize touch-none select-none"
      />

      <ThemeLabHeader ctrl={ctrl} onClose={onClose} />

      {!uiPrefs.collapsed ? (
        <div className="studio-divider min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto border-t px-3 py-2.5">
          {activeTab === "contrast" ? (
            <ContrastPanel
              evaluations={ctrl.contrastEvaluations}
              isZh={isZh}
              onApplySuggestion={(tokenName, val) => ctrl.setToken(tokenName, val, { immediate: true })}
            />
          ) : activeTab === "presets" ? (
            <PresetsPanel
              theme={ctrl.theme}
              overrides={ctrl.overrides}
              baselines={ctrl.baselines}
              snapshots={ctrl.studioState.snapshots}
              isZh={isZh}
              onSaveSnapshot={ctrl.saveSnapshot}
              onLoadSnapshot={ctrl.handleLoadSnapshot}
              onRenameSnapshot={ctrl.renameSnapshot}
              onDeleteSnapshot={ctrl.deleteSnapshot}
              onImportPatch={ctrl.handleImportPatch}
            />
          ) : (
            <TokenGroupList ctrl={ctrl} />
          )}
        </div>
      ) : null}
    </aside>
  );
}

/** 管理员专属主题实验工作台：仅管理员可见，支持全维色彩与光学微调、非阻塞光学诊断、A/B 对比与安全导入导出。 */
export function ThemeLab() {
  const isAdmin = useAdminVisible("access.role.show");
  const themeCtx = useOptionalTheme();
  const i18n = useContext(I18nContext);
  const isZh = (i18n?.locale ?? "zh-CN").startsWith("zh");
  const theme: ThemeName = themeCtx?.theme ?? DEFAULT_THEME;
  const studioState = useThemeStudioState();
  const [open, setOpen] = useState(false);

  const overrideCount = Object.keys(overridesForTheme(theme, studioState)).length;

  useEffect(() => {
    if (!isAdmin) return;
    applyThemeStudioNow(theme);
  }, [isAdmin, theme]);

  if (!isAdmin) return null;

  return (
    <>
      {!open ? (
        <button
          type="button"
          data-theme-lab-trigger=""
          aria-label={isZh ? "打开主题工作台" : "Open Theme Studio"}
          onClick={() => setOpen(true)}
          className="theme-studio-trigger fixed right-3 bottom-9 z-(--z-float) inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-transform hover:scale-[1.02]"
        >
          <Sparkles aria-hidden className="studio-text-accent size-3.5" />
          <span>{isZh ? "主题工作台" : "Theme Studio"}</span>
          {overrideCount > 0 ? (
            <span className="studio-pill-accent rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums">
              {overrideCount}
            </span>
          ) : null}
        </button>
      ) : null}
      {open ? <ThemeStudioPanel onClose={() => setOpen(false)} /> : null}
    </>
  );
}
