import { useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { clsx } from "clsx";
import {
  AlertTriangle,
  Archive,
  ChevronDown,
  ChevronUp,
  Columns2,
  Eye,
  GripHorizontal,
  Lock,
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
  Unlock,
  Wand2,
  X,
} from "lucide-react";
import { useAdminVisible } from "../../access";
import { I18nContext } from "../../i18n/i18n-context";
import { createStorageStore, jsonCodec, STORAGE_KEYS } from "../../primitive/storage";
import { DEFAULT_THEME, THEMES, getThemeManifest } from "../../theme/theme";
import { useOptionalTheme } from "../../theme/theme-context";
import type { ThemeName } from "../../theme/types";
import { ColorControl } from "./ColorControl";
import { ContrastPanel } from "./ContrastPanel";
import { PresetsPanel } from "./PresetsPanel";
import {
  deriveAccentHarmony,
  evaluateContrastPairs,
  formatHex,
  parseCssColor,
} from "./color-engine";
import {
  applyStudioBatchPatch,
  applyThemeStudioNow,
  deleteStudioSnapshot,
  getThemeStudioState,
  historyCountsForTheme,
  loadStudioSnapshot,
  overridesForTheme,
  redoStudio,
  renameStudioSnapshot,
  resetStudioGroup,
  resetStudioTheme,
  resetStudioToken,
  saveStudioSnapshot,
  setAbCompareOriginal,
  setStudioTokenOverride,
  subscribeThemeStudio,
  undoStudio,
  type ThemeSnapshot,
} from "./studio-store";
import {
  TOKEN_GROUPS,
  formatScalarValue,
  parseScalarValue,
  pickText,
  readThemeBaselines,
  tokensForTheme,
  type ScalarTokenSpec,
  type SelectTokenSpec,
  type StudioTabId,
  type TokenGroupMeta,
  type TokenSpec,
} from "./token-schema";
import { parseHudPlacement, type PerfHudPlacement } from "../../primitive/perf/hudPlacement";
import { useFloatingHud } from "../use-floating-hud";

const themeLabPlacementStore = createStorageStore<PerfHudPlacement>({
  key: STORAGE_KEYS.themeLabPlacement,
  fallback: { kind: "corner", corner: "bottom-right" },
  codec: jsonCodec<PerfHudPlacement>({
    validate: (v) => (v && typeof v === "object" ? parseHudPlacement(v) : undefined),
  }),
});
import "./theme-studio.css";

interface StudioUiPrefs {
  readonly dockMode: "floating" | "dock-right";
  readonly collapsed: boolean;
}

const uiPrefsStore = createStorageStore<StudioUiPrefs>({
  key: STORAGE_KEYS.themeLabUiPrefs,
  fallback: { dockMode: "dock-right", collapsed: false },
  codec: jsonCodec<StudioUiPrefs>({
    validate: (v) => {
      if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
      const obj = v as Record<string, unknown>;
      const dockMode = obj.dockMode === "floating" || obj.dockMode === "dock-right" ? obj.dockMode : "dock-right";
      const collapsed = typeof obj.collapsed === "boolean" ? obj.collapsed : false;
      return { dockMode, collapsed };
    },
  }),
});

function useThemeStudioState() {
  return useSyncExternalStore(subscribeThemeStudio, getThemeStudioState, getThemeStudioState);
}

function ScalarControl({
  token,
  baseline,
  override,
  isZh,
  onChange,
  onReset,
}: {
  readonly token: ScalarTokenSpec;
  readonly baseline: string;
  readonly override: string | undefined;
  readonly isZh: boolean;
  readonly onChange: (value: string, coalesce?: boolean) => void;
  readonly onReset: () => void;
}) {
  const current = override ?? baseline;
  const changed = override !== undefined && override !== baseline;
  const parsed = parseScalarValue(current);
  const label = pickText(token.label, isZh);

  return (
    <div
      className="rounded-lg border px-2 py-1.5"
      style={{
        borderColor: changed ? "var(--studio-accent)" : "var(--studio-border-subtle)",
        background: changed ? "var(--studio-bg-active)" : "transparent",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="truncate text-[11px] font-medium"
          style={{ color: changed ? "var(--studio-accent)" : "var(--studio-fg)" }}
          title={token.name}
        >
          {label}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <span className="font-mono text-[10.5px] tabular-nums" style={{ color: "var(--studio-fg)" }}>
            {parsed ? formatScalarValue(parsed.value, parsed.unit || token.unit) : current || "—"}
          </span>
          {changed ? (
            <button
              type="button"
              onClick={onReset}
              aria-label={`${isZh ? "重置" : "Reset"} ${label}`}
              className="inline-flex size-4 items-center justify-center rounded hover:bg-(--studio-bg-hover)"
              style={{ color: "var(--studio-fg-secondary)" }}
            >
              <RotateCcw className="size-2.5" />
            </button>
          ) : null}
        </div>
      </div>
      {parsed ? (
        <input
          type="range"
          min={token.min}
          max={token.max}
          step={token.step}
          value={parsed.value}
          aria-label={label}
          onChange={(e) => onChange(formatScalarValue(Number(e.target.value), token.unit), true)}
          className="theme-studio-range mt-1 w-full"
        />
      ) : (
        <div className="mt-0.5 font-mono text-[10px]" style={{ color: "var(--studio-fg-muted)" }}>
          {token.name}
        </div>
      )}
    </div>
  );
}

function SelectControl({
  token,
  baseline,
  override,
  isZh,
  onChange,
  onReset,
}: {
  readonly token: SelectTokenSpec;
  readonly baseline: string;
  readonly override: string | undefined;
  readonly isZh: boolean;
  readonly onChange: (value: string) => void;
  readonly onReset: () => void;
}) {
  const current = override ?? baseline;
  const changed = override !== undefined && override !== baseline;
  const label = pickText(token.label, isZh);

  return (
    <div
      className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5"
      style={{
        borderColor: changed ? "var(--studio-accent)" : "var(--studio-border-subtle)",
        background: changed ? "var(--studio-bg-active)" : "transparent",
      }}
    >
      <span
        className="truncate text-[11px] font-medium"
        style={{ color: changed ? "var(--studio-accent)" : "var(--studio-fg)" }}
        title={token.name}
      >
        {label}
      </span>
      <div className="flex shrink-0 items-center gap-1">
        <select
          value={current}
          aria-label={label}
          onChange={(e) => onChange(e.target.value)}
          className="rounded border px-1.5 py-0.5 font-mono text-[10.5px]"
          style={{
            background: "var(--studio-bg-inset)",
            color: "var(--studio-fg)",
            borderColor: "var(--studio-border)",
          }}
        >
          {token.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {pickText(opt.label, isZh)}
            </option>
          ))}
        </select>
        {changed ? (
          <button
            type="button"
            onClick={onReset}
            aria-label={`${isZh ? "重置" : "Reset"} ${label}`}
            className="inline-flex size-4 items-center justify-center rounded hover:bg-(--studio-bg-hover)"
            style={{ color: "var(--studio-fg-secondary)" }}
          >
            <RotateCcw className="size-2.5" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function ThemeStudioPanel({ onClose }: { readonly onClose: () => void }) {
  const themeCtx = useOptionalTheme();
  const i18n = useContext(I18nContext);
  const isZh = (i18n?.locale ?? "zh-CN").startsWith("zh");
  const theme: ThemeName = themeCtx?.theme ?? DEFAULT_THEME;
  const manifest = getThemeManifest(theme);

  const rootRef = useRef<HTMLElement>(null);
  const studioState = useThemeStudioState();
  const [uiPrefs, setUiPrefs] = useState<StudioUiPrefs>(() => uiPrefsStore.get());
  const isFloating = uiPrefs.dockMode === "floating";
  const [placement, setPlacement] = useState<PerfHudPlacement>(() => themeLabPlacementStore.get());
  const drag = useFloatingHud({
    ref: rootRef,
    placement,
    onCommitPlacement: (next) => {
      setPlacement(next);
      themeLabPlacementStore.set(next);
    },
    enabled: isFloating,
    placedDatasetKey: "labPlaced",
  });

  const [activeTab, setActiveTab] = useState<StudioTabId>("color");
  const [search, setSearch] = useState("");
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [rawUnlocked, setRawUnlocked] = useState(false);
  const [preserveManualAccent, setPreserveManualAccent] = useState(true);

  const tokens = useMemo(() => tokensForTheme(theme), [theme]);
  const overrides = overridesForTheme(theme, studioState);
  const { undoCount, redoCount } = historyCountsForTheme(theme, studioState);

  const [baselines, setBaselines] = useState<Record<string, string>>(() => readThemeBaselines(tokens));

  // 主题切换时，先同步写入新主题的预览覆盖，再读取真实计算样式基准
  useEffect(() => {
    applyThemeStudioNow(theme);
    let cancelled = false;
    const sync = () => {
      if (!cancelled) setBaselines(readThemeBaselines(tokens));
    };
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame(sync) : null;
    if (raf === null) queueMicrotask(sync);
    drag.place();
    return () => {
      cancelled = true;
      if (raf !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
    };
  }, [theme, tokens, themeCtx?.runtime]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateUiPrefs = (patch: Partial<StudioUiPrefs>) => {
    const next = { ...uiPrefs, ...patch };
    setUiPrefs(next);
    uiPrefsStore.set(next);
  };

  const resolvedValues = useMemo(() => {
    const map: Record<string, string> = { ...baselines };
    if (!studioState.abCompareOriginal) {
      for (const [k, v] of Object.entries(overrides)) map[k] = v;
    }
    return map;
  }, [baselines, overrides, studioState.abCompareOriginal]);

  const contrastEvaluations = useMemo(() => evaluateContrastPairs(resolvedValues), [resolvedValues]);
  const contrastFailCount = useMemo(
    () => contrastEvaluations.filter((e) => !e.passes).length,
    [contrastEvaluations],
  );

  const changedCount = useMemo(
    () => Object.entries(overrides).filter(([name, val]) => baselines[name] !== val).length,
    [overrides, baselines],
  );

  const query = search.trim().toLowerCase();

  const visibleGroups = useMemo(() => {
    if (activeTab === "contrast" || activeTab === "presets") return [];
    const groups: { readonly meta: TokenGroupMeta; readonly items: readonly TokenSpec[] }[] = [];
    for (const meta of TOKEN_GROUPS) {
      if (meta.tab !== activeTab) continue;
      const items = tokens.filter((t) => {
        if (t.group !== meta.id) return false;
        if (onlyChanged && !(t.name in overrides && overrides[t.name] !== baselines[t.name])) return false;
        if (query) {
          const hay = `${t.name} ${t.label.zh} ${t.label.en}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });
      if (items.length > 0 || (meta.guarded && !query && !onlyChanged)) {
        groups.push({ meta, items });
      }
    }
    return groups;
  }, [activeTab, tokens, onlyChanged, overrides, baselines, query]);

  const currentAccentColor = parseCssColor(resolvedValues["--color-accent-solid"] ?? "") ?? { r: 96, g: 165, b: 250, a: 1 };

  const handleDeriveAccent = (seedHex?: string) => {
    const seed = seedHex ? parseCssColor(seedHex) : currentAccentColor;
    if (!seed) return;
    const derived = deriveAccentHarmony(seed, manifest.colorScheme, {
      preserveManual: preserveManualAccent ? overrides : undefined,
    });
    applyStudioBatchPatch(theme, derived);
  };

  const handleLoadSnapshot = (snap: ThemeSnapshot) => {
    loadStudioSnapshot(snap.id);
    if (snap.theme !== theme) themeCtx?.setTheme(snap.theme);
  };

  const handleImportPatch = (targetTheme: ThemeName, patch: Record<string, string>) => {
    applyStudioBatchPatch(targetTheme, patch, { replace: true });
    if (targetTheme !== theme) themeCtx?.setTheme(targetTheme);
  };

  const tabs: readonly { readonly id: StudioTabId; readonly label: string; readonly icon: typeof Palette; readonly badge?: number }[] = [
    { id: "color", label: isZh ? "色彩" : "Color", icon: Palette },
    { id: "light", label: isZh ? "光影" : "Optics", icon: SunMedium },
    { id: "geometry", label: isZh ? "几何" : "Motion", icon: SlidersHorizontal },
    { id: "contrast", label: isZh ? "对比度" : "WCAG", icon: ShieldAlert, badge: contrastFailCount || undefined },
    { id: "presets", label: isZh ? "快照" : "Presets", icon: Archive },
  ];

  return (
    <aside
      ref={rootRef}
      aria-label={isZh ? "主题实验工作台" : "Theme Studio"}
      data-theme-lab=""
      data-studio-dock={uiPrefs.dockMode}
      data-lab-placed={isFloating ? undefined : "true"}
      className={clsx(
        "theme-studio-shell fixed z-(--z-popover) flex flex-col text-xs will-change-transform",
        isFloating
          ? "top-0 left-0 w-[392px] max-w-[calc(100vw-24px)] rounded-2xl"
          : "top-14 right-3 bottom-9 w-[400px] max-w-[calc(100vw-24px)] rounded-2xl",
        isFloating && !uiPrefs.collapsed && "max-h-[min(84dvh,760px)]",
        uiPrefs.collapsed && "bottom-auto max-h-none",
      )}
    >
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
          {isFloating ? <GripHorizontal aria-hidden className="size-3.5 shrink-0" style={{ color: "var(--studio-fg-muted)" }} /> : null}
          <Sparkles aria-hidden className="size-3.5 shrink-0" style={{ color: "var(--studio-accent)" }} />
          <span className="truncate text-[12px] font-semibold tracking-tight">
            {isZh ? "主题工作台" : "Theme Studio"}
          </span>
          {changedCount > 0 ? (
            <span
              className="rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums"
              style={{ background: "var(--studio-bg-active)", color: "var(--studio-accent)" }}
            >
              {changedCount}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <select
            aria-label={isZh ? "切换预览主题" : "Switch preview theme"}
            value={theme}
            onChange={(e) => themeCtx?.setTheme(e.target.value as ThemeName)}
            className="rounded-md border px-1.5 py-0.5 font-mono text-[10.5px]"
            style={{
              background: "var(--studio-bg-inset)",
              color: "var(--studio-fg)",
              borderColor: "var(--studio-border)",
            }}
          >
            {THEMES.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => updateUiPrefs({ dockMode: isFloating ? "dock-right" : "floating" })}
            aria-label={isFloating ? (isZh ? "停靠右侧" : "Dock right") : isZh ? "自由浮窗" : "Float panel"}
            title={isFloating ? (isZh ? "停靠右侧" : "Dock right") : isZh ? "自由浮窗" : "Float panel"}
            className="inline-flex size-6 items-center justify-center rounded-md hover:bg-(--studio-bg-hover)"
            style={{ color: "var(--studio-fg-secondary)" }}
          >
            {isFloating ? <PanelRight className="size-3.5" /> : <Move className="size-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => updateUiPrefs({ collapsed: !uiPrefs.collapsed })}
            aria-label={uiPrefs.collapsed ? (isZh ? "展开工作台" : "Expand") : isZh ? "折叠工作台" : "Collapse"}
            className="inline-flex size-6 items-center justify-center rounded-md hover:bg-(--studio-bg-hover)"
            style={{ color: "var(--studio-fg-secondary)" }}
          >
            {uiPrefs.collapsed ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={isZh ? "关闭主题工作台" : "Close Theme Studio"}
            className="inline-flex size-6 items-center justify-center rounded-md hover:bg-(--studio-bg-hover)"
            style={{ color: "var(--studio-fg-secondary)" }}
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* ── 高可读操作栏：A/B 对比 + Undo/Redo + 永远清晰的安全还原键 ── */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 border-t px-3 py-2"
        style={{ borderColor: "var(--studio-border-subtle)" }}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAbCompareOriginal(!studioState.abCompareOriginal)}
            aria-pressed={studioState.abCompareOriginal}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors"
            style={{
              background: studioState.abCompareOriginal ? "var(--studio-warn-bg)" : "var(--studio-bg-elevated)",
              color: studioState.abCompareOriginal ? "var(--studio-warn)" : "var(--studio-fg)",
              borderColor: studioState.abCompareOriginal ? "var(--studio-warn)" : "var(--studio-border)",
            }}
          >
            <Columns2 className="size-3" />
            {studioState.abCompareOriginal ? (isZh ? "正看原版" : "Original") : isZh ? "A/B 对比" : "A/B"}
          </button>

          <button
            type="button"
            onClick={() => undoStudio(theme)}
            disabled={undoCount === 0}
            aria-label={isZh ? "撤销" : "Undo"}
            title={`${isZh ? "撤销" : "Undo"} (${undoCount})`}
            className="inline-flex items-center gap-0.5 rounded-md border px-1.5 py-1 text-[10.5px] disabled:opacity-35"
            style={{ background: "var(--studio-bg-elevated)", color: "var(--studio-fg)", borderColor: "var(--studio-border)" }}
          >
            <Undo2 className="size-3" />
            {undoCount > 0 ? <span className="font-mono text-[9.5px]">{undoCount}</span> : null}
          </button>

          <button
            type="button"
            onClick={() => redoStudio(theme)}
            disabled={redoCount === 0}
            aria-label={isZh ? "重做" : "Redo"}
            title={`${isZh ? "重做" : "Redo"} (${redoCount})`}
            className="inline-flex items-center gap-0.5 rounded-md border px-1.5 py-1 text-[10.5px] disabled:opacity-35"
            style={{ background: "var(--studio-bg-elevated)", color: "var(--studio-fg)", borderColor: "var(--studio-border)" }}
          >
            <Redo2 className="size-3" />
            {redoCount > 0 ? <span className="font-mono text-[9.5px]">{redoCount}</span> : null}
          </button>
        </div>

        <button
          type="button"
          data-studio-reset=""
          onClick={() => resetStudioTheme(theme)}
          className={clsx(
            "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition-all",
            changedCount > 0 ? "theme-studio-reset-emergency" : "border opacity-75",
          )}
          style={
            changedCount > 0
              ? undefined
              : {
                  background: "var(--studio-bg-elevated)",
                  color: "var(--studio-fg-secondary)",
                  borderColor: "var(--studio-border)",
                }
          }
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
            className="flex items-center gap-0.5 border-t px-2 py-1.5"
            style={{ borderColor: "var(--studio-border-subtle)" }}
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className="relative inline-flex flex-auto items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-[10.5px] font-medium transition-colors"
                  style={{
                    background: active ? "var(--studio-bg-active)" : "transparent",
                    color: active ? "var(--studio-accent)" : "var(--studio-fg-secondary)",
                  }}
                >
                  <Icon className="size-3 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.badge ? (
                    <span
                      className="shrink-0 rounded-full px-1 font-mono text-[9px] font-bold leading-tight"
                      style={{ background: "var(--studio-danger)", color: "var(--studio-reset-fg)" }}
                    >
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* ── A/B 原版预览提示条 ── */}
          {studioState.abCompareOriginal ? (
            <div
              className="flex items-center justify-between border-t px-3 py-1.5 text-[10.5px]"
              style={{
                borderColor: "var(--studio-warn)",
                background: "var(--studio-warn-bg)",
                color: "var(--studio-warn)",
              }}
            >
              <span className="flex items-center gap-1 font-medium">
                <Eye className="size-3" />
                {isZh ? "正在预览未修改原版主题（你的补丁已保留）" : "Previewing untouched original (patch kept)"}
              </span>
              <button
                type="button"
                onClick={() => setAbCompareOriginal(false)}
                className="underline"
              >
                {isZh ? "切回调优版" : "Back to edited"}
              </button>
            </div>
          ) : null}

          {/* ── 搜索与“仅看已改”筛选（令牌编辑页签展示） ── */}
          {activeTab !== "contrast" && activeTab !== "presets" ? (
            <div
              className="flex items-center gap-1.5 border-t px-3 py-2"
              style={{ borderColor: "var(--studio-border-subtle)" }}
            >
              <div className="relative min-w-0 flex-1">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2"
                  style={{ color: "var(--studio-fg-muted)" }}
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isZh ? "搜索令牌名或中文语义…" : "Filter tokens…"}
                  aria-label={isZh ? "搜索令牌" : "Filter tokens"}
                  className="w-full rounded-md border py-1 pr-2 pl-6 text-[11px] focus:outline-none"
                  style={{
                    background: "var(--studio-bg-inset)",
                    color: "var(--studio-fg)",
                    borderColor: "var(--studio-border)",
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => setOnlyChanged((v) => !v)}
                aria-pressed={onlyChanged}
                className="shrink-0 rounded-md border px-2 py-1 text-[10.5px] font-medium"
                style={{
                  background: onlyChanged ? "var(--studio-bg-active)" : "var(--studio-bg-elevated)",
                  color: onlyChanged ? "var(--studio-accent)" : "var(--studio-fg-secondary)",
                  borderColor: onlyChanged ? "var(--studio-accent)" : "var(--studio-border)",
                }}
              >
                {isZh ? `仅看已改 (${changedCount})` : `Changed (${changedCount})`}
              </button>
            </div>
          ) : null}

          {/* ── 主滚动区 ── */}
          <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto border-t px-3 py-2.5" style={{ borderColor: "var(--studio-border-subtle)" }}>
            {activeTab === "contrast" ? (
              <ContrastPanel
                evaluations={contrastEvaluations}
                isZh={isZh}
                onApplySuggestion={(tokenName, val) => setStudioTokenOverride(theme, tokenName, val, { immediate: true })}
              />
            ) : activeTab === "presets" ? (
              <PresetsPanel
                theme={theme}
                overrides={overrides}
                baselines={baselines}
                snapshots={studioState.snapshots}
                isZh={isZh}
                onSaveSnapshot={(name) => saveStudioSnapshot(theme, name)}
                onLoadSnapshot={handleLoadSnapshot}
                onRenameSnapshot={renameStudioSnapshot}
                onDeleteSnapshot={deleteStudioSnapshot}
                onImportPatch={handleImportPatch}
              />
            ) : (
              <div className="space-y-3">
                {/* 主色联动派生卡片（色彩页签顶部） */}
                {activeTab === "color" && !onlyChanged && !query ? (
                  <div
                    className="space-y-2 rounded-xl border p-2.5"
                    style={{ borderColor: "var(--studio-border)", background: "var(--studio-bg-elevated)" }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                        <Wand2 className="size-3.5" style={{ color: "var(--studio-accent)" }} />
                        <span>{isZh ? "主色 OKLCH 联动派生" : "OKLCH Accent Harmony"}</span>
                      </div>
                      <label className="flex cursor-pointer items-center gap-1 text-[10px]" style={{ color: "var(--studio-fg-secondary)" }}>
                        <input
                          type="checkbox"
                          checked={preserveManualAccent}
                          onChange={(e) => setPreserveManualAccent(e.target.checked)}
                        />
                        {isZh ? "保留手调项" : "Keep manual"}
                      </label>
                    </div>
                    <div className="flex items-center gap-2">
                      <label
                        className="relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-md border"
                        style={{ borderColor: "var(--studio-border)", backgroundColor: formatHex(currentAccentColor, true) }}
                        title={isZh ? "选择主色并一键联动派生" : "Pick seed accent"}
                      >
                        <input
                          type="color"
                          aria-label={isZh ? "主色派生种子色" : "Accent harmony seed"}
                          value={formatHex(currentAccentColor, true)}
                          onChange={(e) => handleDeriveAccent(e.target.value)}
                          className="absolute inset-0 cursor-pointer opacity-0"
                        />
                      </label>
                      <p className="min-w-0 flex-1 text-[10px] leading-snug" style={{ color: "var(--studio-fg-secondary)" }}>
                        {isZh
                          ? `按 ${manifest.colorScheme === "dark" ? "暗色" : "浅色"}极性协调生成主色、悬停、强调字、柔和底与反差按钮字色。`
                          : `Derives accent, hover, tint, glow & accessible button ink for ${manifest.colorScheme} mode.`}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleDeriveAccent()}
                        className="shrink-0 rounded-md border px-2 py-1 text-[10.5px] font-medium"
                        style={{
                          background: "var(--studio-bg-active)",
                          color: "var(--studio-accent)",
                          borderColor: "var(--studio-accent)",
                        }}
                      >
                        {isZh ? "一键派生" : "Derive"}
                      </button>
                    </div>
                  </div>
                ) : null}

                {visibleGroups.length === 0 ? (
                  <p className="py-8 text-center text-[11px]" style={{ color: "var(--studio-fg-muted)" }}>
                    {onlyChanged
                      ? isZh
                        ? "当前分区尚无已修改的令牌。"
                        : "No modified tokens in this section."
                      : isZh
                        ? "没有匹配的令牌。"
                        : "No matching tokens."}
                  </p>
                ) : (
                  visibleGroups.map(({ meta, items }) => {
                    const groupChangedCount = items.filter(
                      (t) => t.name in overrides && overrides[t.name] !== baselines[t.name],
                    ).length;
                    const locked = Boolean(meta.guarded && !rawUnlocked);

                    return (
                      <section key={meta.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-[11px] font-semibold" style={{ color: "var(--studio-fg-secondary)" }}>
                              {pickText(meta.label, isZh)}
                            </h3>
                            <span className="font-mono text-[9.5px]" style={{ color: "var(--studio-fg-muted)" }}>
                              {items.length}
                            </span>
                            {groupChangedCount > 0 ? (
                              <span
                                className="rounded px-1 font-mono text-[9.5px]"
                                style={{ background: "var(--studio-bg-active)", color: "var(--studio-accent)" }}
                              >
                                +{groupChangedCount}
                              </span>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-1">
                            {meta.guarded ? (
                              <button
                                type="button"
                                onClick={() => setRawUnlocked((v) => !v)}
                                className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium"
                                style={{
                                  background: rawUnlocked ? "var(--studio-warn-bg)" : "var(--studio-bg-elevated)",
                                  color: rawUnlocked ? "var(--studio-warn)" : "var(--studio-fg-secondary)",
                                  borderColor: rawUnlocked ? "var(--studio-warn)" : "var(--studio-border)",
                                }}
                              >
                                {rawUnlocked ? <Unlock className="size-2.5" /> : <Lock className="size-2.5" />}
                                {rawUnlocked ? (isZh ? "已解锁" : "Unlocked") : isZh ? "解锁微调" : "Unlock"}
                              </button>
                            ) : null}
                            {groupChangedCount > 0 ? (
                              <button
                                type="button"
                                onClick={() => resetStudioGroup(theme, meta.id)}
                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] hover:bg-(--studio-bg-hover)"
                                style={{ color: "var(--studio-fg-secondary)" }}
                              >
                                <RotateCcw className="size-2.5" />
                                {isZh ? "重置本组" : "Reset"}
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {meta.guarded && meta.description ? (
                          <div
                            className="flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-[10px]"
                            style={{
                              borderColor: "var(--studio-warn)",
                              background: "var(--studio-warn-bg)",
                              color: "var(--studio-warn)",
                            }}
                          >
                            <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                            <span>{pickText(meta.description, isZh)}</span>
                          </div>
                        ) : null}

                        {!locked ? (
                          <div className="space-y-1">
                            {items.map((token) => {
                              if (token.kind === "color") {
                                return (
                                  <ColorControl
                                    key={token.name}
                                    token={token}
                                    baseline={baselines[token.name] ?? ""}
                                    override={overrides[token.name]}
                                    isZh={isZh}
                                    onChange={(val, coalesce) =>
                                      setStudioTokenOverride(theme, token.name, val, { coalesce })
                                    }
                                    onReset={() => resetStudioToken(theme, token.name)}
                                  />
                                );
                              }
                              if (token.kind === "select") {
                                return (
                                  <SelectControl
                                    key={token.name}
                                    token={token}
                                    baseline={baselines[token.name] ?? ""}
                                    override={overrides[token.name]}
                                    isZh={isZh}
                                    onChange={(val) =>
                                      setStudioTokenOverride(theme, token.name, val, { immediate: true })
                                    }
                                    onReset={() => resetStudioToken(theme, token.name)}
                                  />
                                );
                              }
                              return (
                                <ScalarControl
                                  key={token.name}
                                  token={token}
                                  baseline={baselines[token.name] ?? ""}
                                  override={overrides[token.name]}
                                  isZh={isZh}
                                  onChange={(val, coalesce) =>
                                    setStudioTokenOverride(theme, token.name, val, { coalesce })
                                  }
                                  onReset={() => resetStudioToken(theme, token.name)}
                                />
                              );
                            })}
                          </div>
                        ) : null}
                      </section>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </>
      ) : null}
    </aside>
  );
}

/** 管理员专属主题实验工作台：仅管理员可见，支持全维色彩与光学微调、WCAG 护栏、A/B 对比与安全导入导出。 */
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
          className="theme-studio-trigger fixed right-3 bottom-9 z-(--z-popover) inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-transform hover:scale-[1.02]"
        >
          <Sparkles aria-hidden className="size-3.5" style={{ color: "var(--studio-accent)" }} />
          <span>{isZh ? "主题工作台" : "Theme Studio"}</span>
          {overrideCount > 0 ? (
            <span
              className="rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums"
              style={{ background: "var(--studio-bg-active)", color: "var(--studio-accent)" }}
            >
              {overrideCount}
            </span>
          ) : null}
        </button>
      ) : null}
      {open ? <ThemeStudioPanel onClose={() => setOpen(false)} /> : null}
    </>
  );
}
