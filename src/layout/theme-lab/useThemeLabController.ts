import { useContext, useEffect, useMemo, useState, useSyncExternalStore, type RefObject } from "react";
import { I18nContext } from "../../i18n/i18n-context";
import { diagnoseOpticalRecipe, type OpticalDiagnostic } from "../../primitive/material";
import { createStorageStore, jsonCodec, STORAGE_KEYS } from "../../primitive/storage";
import { parseHudPlacement, type PerfHudPlacement } from "../../runtime/perf/hudPlacement";
import { DEFAULT_THEME, getThemeManifest } from "../../theme/theme";
import { useOptionalTheme } from "../../theme/theme-context";
import type { ThemeName } from "../../theme/types";
import { useFloatingHud } from "../use-floating-hud";
import { deriveAccentHarmony, evaluateContrastPairs, parseCssColor } from "./color-engine";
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
  parseScalarValue,
  readThemeBaselines,
  tokensForTheme,
  type StudioTabId,
  type TokenGroupMeta,
  type TokenSpec,
} from "./token-schema";

export const STUDIO_MIN_WIDTH = 420;
export const STUDIO_MAX_WIDTH = 620;
export const STUDIO_DEFAULT_FLOAT_WIDTH = 460;
export const STUDIO_DEFAULT_DOCK_WIDTH = 480;

export function clampStudioWidth(width: number): number {
  return Math.max(STUDIO_MIN_WIDTH, Math.min(STUDIO_MAX_WIDTH, Math.round(width)));
}

export interface StudioUiPrefs {
  readonly dockMode: "floating" | "dock-right";
  readonly collapsed: boolean;
  readonly panelWidth?: number;
}

const themeLabPlacementStore = createStorageStore<PerfHudPlacement>({
  key: STORAGE_KEYS.themeLabPlacement,
  fallback: { kind: "corner", corner: "bottom-right" },
  codec: jsonCodec<PerfHudPlacement>({
    validate: (v) => (v && typeof v === "object" ? parseHudPlacement(v) : undefined),
  }),
});

const uiPrefsStore = createStorageStore<StudioUiPrefs>({
  key: STORAGE_KEYS.themeLabUiPrefs,
  fallback: { dockMode: "dock-right", collapsed: false },
  codec: jsonCodec<StudioUiPrefs>({
    validate: (v) => {
      if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
      const obj = v as Record<string, unknown>;
      const dockMode = obj.dockMode === "floating" || obj.dockMode === "dock-right" ? obj.dockMode : "dock-right";
      const collapsed = typeof obj.collapsed === "boolean" ? obj.collapsed : false;
      const panelWidth =
        typeof obj.panelWidth === "number" && Number.isFinite(obj.panelWidth)
          ? clampStudioWidth(obj.panelWidth)
          : undefined;
      return panelWidth !== undefined ? { dockMode, collapsed, panelWidth } : { dockMode, collapsed };
    },
  }),
});

export function useThemeStudioState() {
  return useSyncExternalStore(subscribeThemeStudio, getThemeStudioState, getThemeStudioState);
}

export function useThemeLabController(rootRef: RefObject<HTMLElement | null>) {
  const themeCtx = useOptionalTheme();
  const i18n = useContext(I18nContext);
  const isZh = (i18n?.locale ?? "zh-CN").startsWith("zh");
  const theme: ThemeName = themeCtx?.theme ?? DEFAULT_THEME;
  const manifest = getThemeManifest(theme);

  const studioState = useThemeStudioState();
  const [uiPrefs, setUiPrefs] = useState<StudioUiPrefs>(() => uiPrefsStore.get());
  const isFloating = uiPrefs.dockMode === "floating";
  const panelWidth = clampStudioWidth(
    uiPrefs.panelWidth ?? (isFloating ? STUDIO_DEFAULT_FLOAT_WIDTH : STUDIO_DEFAULT_DOCK_WIDTH),
  );
  const [placement, setPlacement] = useState<PerfHudPlacement>(() => themeLabPlacementStore.get());
  const drag = useFloatingHud({
    ref: rootRef,
    placement,
    onCommitPlacement: (next) => {
      setPlacement(next);
      themeLabPlacementStore.set(next);
    },
    enabled: isFloating,
    layoutKey: `${uiPrefs.collapsed}:${panelWidth}`,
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

  // 非阻塞光学诊断：实时估算对比度、暗色外发光、静态描边与模糊预算（永不阻断保存/导出）
  const opticalDiagnostics: readonly OpticalDiagnostic[] = useMemo(() => {
    const blurParsed = parseScalarValue(resolvedValues["--surface-blur"] ?? "");
    return diagnoseOpticalRecipe({
      colorScheme: manifest.colorScheme,
      canvas: resolvedValues["--color-canvas"] ?? resolvedValues["--color-surface-canvas"],
      ink: resolvedValues["--color-ink"] ?? resolvedValues["--color-text-primary"],
      rim: resolvedValues["--border-gradient-card-stop-1"] ?? resolvedValues["--overlay-rim"],
      glow: resolvedValues["--color-accent-glow"],
      blurPx: blurParsed?.value,
    });
  }, [manifest.colorScheme, resolvedValues]);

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

  const currentAccentColor =
    parseCssColor(resolvedValues["--color-accent-solid"] ?? "") ?? { r: 96, g: 165, b: 250, a: 1 };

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

  return {
    theme,
    setTheme: (next: ThemeName) => themeCtx?.setTheme(next),
    manifest,
    isZh,
    studioState,
    uiPrefs,
    updateUiPrefs,
    isFloating,
    panelWidth,
    drag,
    activeTab,
    setActiveTab,
    search,
    setSearch,
    onlyChanged,
    setOnlyChanged,
    rawUnlocked,
    setRawUnlocked,
    preserveManualAccent,
    setPreserveManualAccent,
    overrides,
    baselines,
    undoCount,
    redoCount,
    contrastEvaluations,
    contrastFailCount,
    opticalDiagnostics,
    changedCount,
    query,
    visibleGroups,
    currentAccentColor,
    handleDeriveAccent,
    handleLoadSnapshot,
    handleImportPatch,
    setAbCompareOriginal,
    undo: () => undoStudio(theme),
    redo: () => redoStudio(theme),
    resetTheme: () => resetStudioTheme(theme),
    resetGroup: (groupId: TokenGroupMeta["id"]) => resetStudioGroup(theme, groupId),
    setToken: (tokenName: string, val: string, opts?: { coalesce?: boolean; immediate?: boolean }) =>
      setStudioTokenOverride(theme, tokenName, val, opts),
    resetToken: (tokenName: string) => resetStudioToken(theme, tokenName),
    saveSnapshot: (name: string) => saveStudioSnapshot(theme, name),
    renameSnapshot: renameStudioSnapshot,
    deleteSnapshot: deleteStudioSnapshot,
  };
}

export type ThemeLabController = ReturnType<typeof useThemeLabController>;
