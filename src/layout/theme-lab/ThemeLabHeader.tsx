import { clsx } from "clsx";
import {
  Archive,
  ChevronDown,
  ChevronUp,
  Columns2,
  Eye,
  GripHorizontal,
  Move,
  Palette,
  PanelRight,
  Redo2,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  SunMedium,
  Undo2,
  X,
} from "lucide-react";
import { THEMES } from "../../theme/theme";
import type { ThemeName } from "../../theme/types";

const THEME_SEGMENT_META: Record<
  ThemeName,
  { readonly zh: string; readonly en: string; readonly swatchClass: string }
> = {
  dark: { zh: "暗色", en: "Dark", swatchClass: "studio-swatch-dark" },
  light: { zh: "亮色", en: "Light", swatchClass: "studio-swatch-light" },
  glass: { zh: "玻璃", en: "Glass", swatchClass: "studio-swatch-glass" },
};
import type { StudioTabId } from "./token-schema";
import type { ThemeLabController } from "./useThemeLabController";

export function ThemeLabHeader({
  ctrl,
  onClose,
}: {
  readonly ctrl: ThemeLabController;
  readonly onClose: () => void;
}) {
  const { isZh, isFloating, drag, uiPrefs, changedCount, theme, studioState, undoCount, redoCount } = ctrl;

  const tabs: readonly {
    readonly id: StudioTabId;
    readonly label: string;
    readonly icon: typeof Palette;
    readonly badge?: number;
  }[] = [
    { id: "color", label: isZh ? "色彩" : "Color", icon: Palette },
    { id: "light", label: isZh ? "光影" : "Optics", icon: SunMedium },
    { id: "geometry", label: isZh ? "几何" : "Motion", icon: SlidersHorizontal },
    { id: "contrast", label: isZh ? "对比度" : "WCAG", icon: ShieldAlert, badge: ctrl.contrastFailCount || undefined },
    { id: "presets", label: isZh ? "快照" : "Presets", icon: Archive },
  ];

  return (
    <>
      {/* ── 顶栏：拖拽把手 + 主题切换器 + 停靠/折叠/关闭 ── */}
      <div
        data-lab-drag-handle=""
        {...drag.handleProps}
        className={clsx(
          "flex touch-none items-center justify-between gap-2 px-3 py-2.5",
          isFloating ? (drag.dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-default",
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {isFloating ? <GripHorizontal aria-hidden className="studio-text-muted size-3.5 shrink-0" /> : null}
          <Sparkles aria-hidden className="studio-text-accent size-3.5 shrink-0" />
          <span className="truncate text-[12px] font-semibold tracking-tight">
            {isZh ? "主题工作台" : "Theme Studio"}
          </span>
          {changedCount > 0 ? (
            <span className="studio-pill-accent rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums">
              {changedCount}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div
            role="group"
            data-testid="studio-theme-segment"
            aria-label={isZh ? "切换预览主题" : "Switch preview theme"}
            className="studio-theme-segment inline-flex items-center rounded-full border p-0.5"
          >
            {THEMES.map((id) => {
              const meta = THEME_SEGMENT_META[id];
              const active = theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-theme-segment={id}
                  aria-pressed={active}
                  onClick={() => ctrl.setTheme(id)}
                  className={clsx(
                    "studio-theme-segment-btn inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                    active ? "studio-theme-segment-active" : "studio-text-secondary hover:text-(--studio-fg)",
                  )}
                >
                  <span
                    aria-hidden
                    className={clsx("size-2.5 shrink-0 rounded-full border", meta.swatchClass)}
                  />
                  <span>{isZh ? meta.zh : meta.en}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => ctrl.updateUiPrefs({ dockMode: isFloating ? "dock-right" : "floating" })}
            aria-label={isFloating ? (isZh ? "停靠右侧" : "Dock right") : isZh ? "自由浮窗" : "Float panel"}
            title={isFloating ? (isZh ? "停靠右侧" : "Dock right") : isZh ? "自由浮窗" : "Float panel"}
            className="studio-text-secondary inline-flex size-6 items-center justify-center rounded-md hover:bg-(--studio-bg-hover)"
          >
            {isFloating ? <PanelRight className="size-3.5" /> : <Move className="size-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => ctrl.updateUiPrefs({ collapsed: !uiPrefs.collapsed })}
            aria-label={uiPrefs.collapsed ? (isZh ? "展开工作台" : "Expand") : isZh ? "折叠工作台" : "Collapse"}
            className="studio-text-secondary inline-flex size-6 items-center justify-center rounded-md hover:bg-(--studio-bg-hover)"
          >
            {uiPrefs.collapsed ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={isZh ? "关闭主题工作台" : "Close Theme Studio"}
            className="studio-text-secondary inline-flex size-6 items-center justify-center rounded-md hover:bg-(--studio-bg-hover)"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* ── 高可读操作栏：A/B 对比 + Undo/Redo + 安全还原键 ── */}
      <div className="studio-divider flex flex-wrap items-center justify-between gap-1.5 border-t px-3 py-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => ctrl.setAbCompareOriginal(!studioState.abCompareOriginal)}
            aria-pressed={studioState.abCompareOriginal}
            className={clsx(
              "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors",
              studioState.abCompareOriginal ? "studio-btn-warn" : "studio-btn",
            )}
          >
            <Columns2 className="size-3" />
            {studioState.abCompareOriginal ? (isZh ? "正看原版" : "Original") : isZh ? "A/B 对比" : "A/B"}
          </button>

          <button
            type="button"
            onClick={ctrl.undo}
            disabled={undoCount === 0}
            aria-label={isZh ? "撤销" : "Undo"}
            title={`${isZh ? "撤销" : "Undo"} (${undoCount})`}
            className="studio-btn inline-flex items-center gap-0.5 rounded-md border px-1.5 py-1 text-[10.5px] disabled:opacity-35"
          >
            <Undo2 className="size-3" />
            {undoCount > 0 ? <span className="font-mono text-[9.5px]">{undoCount}</span> : null}
          </button>

          <button
            type="button"
            onClick={ctrl.redo}
            disabled={redoCount === 0}
            aria-label={isZh ? "重做" : "Redo"}
            title={`${isZh ? "重做" : "Redo"} (${redoCount})`}
            className="studio-btn inline-flex items-center gap-0.5 rounded-md border px-1.5 py-1 text-[10.5px] disabled:opacity-35"
          >
            <Redo2 className="size-3" />
            {redoCount > 0 ? <span className="font-mono text-[9.5px]">{redoCount}</span> : null}
          </button>
        </div>

        <button
          type="button"
          data-studio-reset=""
          onClick={ctrl.resetTheme}
          className={clsx(
            "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition-all",
            changedCount > 0 ? "theme-studio-reset-emergency" : "studio-btn-muted border opacity-75",
          )}
        >
          <RotateCcw className="size-3" />
          {isZh ? "还原主题" : "Reset Theme"}
        </button>
      </div>

      {!uiPrefs.collapsed ? (
        <>
          {/* ── 5 分页签 ── */}
          <div
            role="tablist"
            aria-label={isZh ? "工作台分区" : "Studio sections"}
            className="studio-divider flex items-center gap-0.5 border-t px-2 py-1.5"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = ctrl.activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => ctrl.setActiveTab(tab.id)}
                  className={clsx(
                    "relative inline-flex flex-auto items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-[10.5px] font-medium transition-colors",
                    active ? "studio-tab-active" : "studio-tab",
                  )}
                >
                  <Icon className="size-3 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.badge ? (
                    <span className="studio-pill-danger shrink-0 rounded-full px-1 font-mono text-[9px] font-bold leading-tight">
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* ── A/B 原版预览提示条 ── */}
          {studioState.abCompareOriginal ? (
            <div className="studio-banner-warn flex items-center justify-between border-t px-3 py-1.5 text-[10.5px]">
              <span className="flex items-center gap-1 font-medium">
                <Eye className="size-3" />
                {isZh ? "正在预览未修改原版主题（你的补丁已保留）" : "Previewing untouched original (patch kept)"}
              </span>
              <button
                type="button"
                onClick={() => ctrl.setAbCompareOriginal(false)}
                className="underline"
              >
                {isZh ? "切回调优版" : "Back to edited"}
              </button>
            </div>
          ) : null}

          {/* ── 搜索与“仅看已改”筛选 ── */}
          {ctrl.activeTab !== "contrast" && ctrl.activeTab !== "presets" ? (
            <div className="studio-divider flex items-center gap-1.5 border-t px-3 py-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  aria-hidden
                  className="studio-text-muted pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2"
                />
                <input
                  type="search"
                  value={ctrl.search}
                  onChange={(e) => ctrl.setSearch(e.target.value)}
                  placeholder={isZh ? "搜索令牌名或中文语义…" : "Filter tokens…"}
                  aria-label={isZh ? "搜索令牌" : "Filter tokens"}
                  className="studio-input w-full rounded-md border py-1 pr-2 pl-6 text-[11px] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => ctrl.setOnlyChanged((v) => !v)}
                aria-pressed={ctrl.onlyChanged}
                className={clsx(
                  "shrink-0 rounded-md border px-2 py-1 text-[10.5px] font-medium",
                  ctrl.onlyChanged ? "studio-btn-active" : "studio-btn-muted",
                )}
              >
                {isZh ? `仅看已改 (${changedCount})` : `Changed (${changedCount})`}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}
