import { createStorageStore, jsonCodec, STORAGE_KEYS } from "../../primitive/storage";
import { isThemeName } from "../../theme/theme";
import type { ThemeName } from "../../theme/types";
import { isSafeTokenValue } from "./studio-codec";
import { STUDIO_TOKENS, TOKEN_MAP, tokensInGroup, type TokenGroupId, type TokenOverrides } from "./token-schema";

/**
 * 第 3 层：补丁、有界撤销/重做历史、A/B 对比与命名快照状态机。
 * - 严格按 ThemeName 隔离补丁，切换主题绝不跨主题串色；
 * - 有界历史栈（默认最多 50 步），支持滑杆连续拖动合并；
 * - rAF 节流写入 document.documentElement.style，还原或切换时彻底清除所有行内覆盖，零残留。
 */

export const MAX_HISTORY_STEPS = 50;
const COALESCE_WINDOW_MS = 400;

export type ThemePatch = Readonly<Record<string, string>>;
export type ThemePatchBuckets = Partial<Record<ThemeName, ThemePatch>>;

export interface ThemeSnapshot {
  readonly id: string;
  readonly name: string;
  readonly theme: ThemeName;
  readonly patch: ThemePatch;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface ThemeHistoryBucket {
  readonly past: readonly ThemePatch[];
  readonly future: readonly ThemePatch[];
  readonly lastCoalesceKey: string | null;
  readonly lastCoalesceAt: number;
}

export interface StudioState {
  readonly patches: ThemePatchBuckets;
  readonly history: Partial<Record<ThemeName, ThemeHistoryBucket>>;
  readonly abCompareOriginal: boolean;
  readonly snapshots: readonly ThemeSnapshot[];
}

const EMPTY_HISTORY: ThemeHistoryBucket = {
  past: [],
  future: [],
  lastCoalesceKey: null,
  lastCoalesceAt: 0,
};

function sanitizePatch(theme: ThemeName, raw: unknown): ThemePatch {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const spec = TOKEN_MAP.get(key);
    if (!spec) continue;
    if (spec.themes && !spec.themes.includes(theme)) continue;
    if (typeof val === "string" && isSafeTokenValue(spec, val)) {
      out[key] = val.trim();
    }
  }
  return out;
}

function normalizeBuckets(parsed: unknown): ThemePatchBuckets | undefined {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
  const out: ThemePatchBuckets = {};
  for (const [theme, values] of Object.entries(parsed as Record<string, unknown>)) {
    if (!isThemeName(theme)) continue;
    const clean = sanitizePatch(theme, values);
    if (Object.keys(clean).length > 0) out[theme] = clean;
  }
  return out;
}

function normalizeSnapshots(parsed: unknown): readonly ThemeSnapshot[] | undefined {
  if (!Array.isArray(parsed)) return undefined;
  const out: ThemeSnapshot[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.id !== "string" ||
      !obj.id ||
      typeof obj.name !== "string" ||
      !obj.name.trim() ||
      !isThemeName(obj.theme) ||
      typeof obj.createdAt !== "number" ||
      typeof obj.updatedAt !== "number"
    ) {
      continue;
    }
    out.push({
      id: obj.id,
      name: obj.name.trim().slice(0, 60),
      theme: obj.theme,
      patch: sanitizePatch(obj.theme, obj.patch),
      createdAt: obj.createdAt,
      updatedAt: obj.updatedAt,
    });
  }
  return out;
}

// ── Pure State Transitions (Unit-Testable Without DOM) ───────────────────────

function patchesEqual(a: ThemePatch, b: ThemePatch): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function withThemeBucket(patches: ThemePatchBuckets, theme: ThemeName, patch: ThemePatch): ThemePatchBuckets {
  if (Object.keys(patch).length === 0) {
    return Object.fromEntries(Object.entries(patches).filter(([k]) => k !== theme)) as ThemePatchBuckets;
  }
  return { ...patches, [theme]: patch };
}

function pushBounded(stack: readonly ThemePatch[], item: ThemePatch): readonly ThemePatch[] {
  const next = [...stack, item];
  return next.length > MAX_HISTORY_STEPS ? next.slice(next.length - MAX_HISTORY_STEPS) : next;
}

export function transitionPatch(
  state: StudioState,
  theme: ThemeName,
  nextPatch: ThemePatch,
  options?: { readonly coalesceKey?: string; readonly now?: number },
): StudioState {
  const current = state.patches[theme] ?? {};
  if (patchesEqual(current, nextPatch)) return state;

  const hist = state.history[theme] ?? EMPTY_HISTORY;
  const now = options?.now ?? Date.now();
  const key = options?.coalesceKey ?? null;
  const canCoalesce =
    key !== null &&
    hist.lastCoalesceKey === key &&
    now - hist.lastCoalesceAt <= COALESCE_WINDOW_MS &&
    hist.past.length > 0;

  const nextPast = canCoalesce ? hist.past : pushBounded(hist.past, current);
  const nextPatches = withThemeBucket(state.patches, theme, nextPatch);

  return {
    ...state,
    patches: nextPatches,
    abCompareOriginal: false,
    history: {
      ...state.history,
      [theme]: {
        past: nextPast,
        future: [],
        lastCoalesceKey: key,
        lastCoalesceAt: now,
      },
    },
  };
}

export function transitionUndo(state: StudioState, theme: ThemeName): StudioState {
  const hist = state.history[theme];
  if (!hist || hist.past.length === 0) return state;

  const current = state.patches[theme] ?? {};
  const previous = hist.past[hist.past.length - 1] ?? {};
  const nextPast = hist.past.slice(0, -1);
  const nextFuture = pushBounded(hist.future, current);

  const nextPatches = withThemeBucket(state.patches, theme, previous);

  return {
    ...state,
    patches: nextPatches,
    abCompareOriginal: false,
    history: {
      ...state.history,
      [theme]: {
        past: nextPast,
        future: nextFuture,
        lastCoalesceKey: null,
        lastCoalesceAt: 0,
      },
    },
  };
}

export function transitionRedo(state: StudioState, theme: ThemeName): StudioState {
  const hist = state.history[theme];
  if (!hist || hist.future.length === 0) return state;

  const current = state.patches[theme] ?? {};
  const restored = hist.future[hist.future.length - 1] ?? {};
  const nextFuture = hist.future.slice(0, -1);
  const nextPast = pushBounded(hist.past, current);

  const nextPatches = withThemeBucket(state.patches, theme, restored);

  return {
    ...state,
    patches: nextPatches,
    abCompareOriginal: false,
    history: {
      ...state.history,
      [theme]: {
        past: nextPast,
        future: nextFuture,
        lastCoalesceKey: null,
        lastCoalesceAt: 0,
      },
    },
  };
}

// ── Persisted Stores & Runtime Singleton ─────────────────────────────────────

const patchStorage = createStorageStore<ThemePatchBuckets>({
  key: STORAGE_KEYS.themeLabPreview,
  fallback: {},
  codec: jsonCodec<ThemePatchBuckets>({ validate: normalizeBuckets }),
});

const snapshotStorage = createStorageStore<readonly ThemeSnapshot[]>({
  key: STORAGE_KEYS.themeLabSnapshots,
  fallback: [],
  codec: jsonCodec<readonly ThemeSnapshot[]>({ validate: normalizeSnapshots }),
});

let runtimeState: StudioState = {
  patches: patchStorage.get(),
  history: {},
  abCompareOriginal: false,
  snapshots: snapshotStorage.get(),
};

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

// ── DOM Application (rAF throttled + zero-residue cleanup) ───────────────────

let appliedTheme: ThemeName | null = null;
let appliedNames = new Set<string>();
let pendingRafId: number | null = null;

export function applyThemeStudioNow(
  theme: ThemeName,
  root: HTMLElement = document.documentElement,
): void {
  if (pendingRafId !== null && typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(pendingRafId);
    pendingRafId = null;
  }
  for (const name of appliedNames) {
    root.style.removeProperty(name);
  }
  appliedNames = new Set();
  appliedTheme = theme;

  if (runtimeState.abCompareOriginal) return;

  const patch = runtimeState.patches[theme];
  if (!patch) return;

  for (const [name, value] of Object.entries(patch)) {
    root.style.setProperty(name, value);
    appliedNames.add(name);
  }
}

function scheduleApply(theme: ThemeName): void {
  if (typeof requestAnimationFrame !== "function") {
    applyThemeStudioNow(theme);
    return;
  }
  if (pendingRafId !== null) return;
  pendingRafId = requestAnimationFrame(() => {
    pendingRafId = null;
    applyThemeStudioNow(theme);
  });
}

function commitState(next: StudioState, options?: { readonly immediate?: boolean; readonly syncSnapshots?: boolean }) {
  const prevPatches = runtimeState.patches;
  runtimeState = next;
  if (next.patches !== prevPatches) {
    patchStorage.set(next.patches);
  }
  if (options?.syncSnapshots) {
    snapshotStorage.set(next.snapshots);
  }
  if (appliedTheme) {
    if (options?.immediate) applyThemeStudioNow(appliedTheme);
    else scheduleApply(appliedTheme);
  }
  emit();
}

// ── Public Store API ─────────────────────────────────────────────────────────

export function subscribeThemeStudio(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getThemeStudioState(): StudioState {
  return runtimeState;
}

export function overridesForTheme(theme: ThemeName, state: StudioState = runtimeState): TokenOverrides {
  return state.patches[theme] ?? {};
}

export function historyCountsForTheme(
  theme: ThemeName,
  state: StudioState = runtimeState,
): { readonly undoCount: number; readonly redoCount: number } {
  const h = state.history[theme];
  return {
    undoCount: h?.past.length ?? 0,
    redoCount: h?.future.length ?? 0,
  };
}

export function setStudioTokenOverride(
  theme: ThemeName,
  name: string,
  value: string,
  options?: { readonly coalesce?: boolean; readonly immediate?: boolean },
): void {
  const spec = TOKEN_MAP.get(name);
  if (!spec) return;
  if (spec.themes && !spec.themes.includes(theme)) return;
  if (!isSafeTokenValue(spec, value)) return;

  const current = runtimeState.patches[theme] ?? {};
  const nextPatch = { ...current, [name]: value.trim() };
  const next = transitionPatch(runtimeState, theme, nextPatch, {
    coalesceKey: options?.coalesce ? `${theme}:${name}` : undefined,
  });
  commitState(next, { immediate: options?.immediate });
}

export function applyStudioBatchPatch(
  theme: ThemeName,
  batch: Readonly<Record<string, string>>,
  options?: { readonly replace?: boolean },
): void {
  const clean = sanitizePatch(theme, batch);
  const current = options?.replace ? {} : (runtimeState.patches[theme] ?? {});
  const nextPatch = { ...current, ...clean };
  const next = transitionPatch(runtimeState, theme, nextPatch);
  commitState(next, { immediate: true });
}

export function resetStudioToken(theme: ThemeName, name: string): void {
  const current = runtimeState.patches[theme];
  if (!current || !(name in current)) return;
  const nextPatch = Object.fromEntries(Object.entries(current).filter(([k]) => k !== name));
  commitState(transitionPatch(runtimeState, theme, nextPatch), { immediate: true });
}

export function resetStudioGroup(theme: ThemeName, group: TokenGroupId): void {
  const current = runtimeState.patches[theme];
  if (!current) return;
  const groupNames = new Set<string>(tokensInGroup(theme, group).map((t) => t.name));
  const nextPatch = Object.fromEntries(Object.entries(current).filter(([k]) => !groupNames.has(k)));
  commitState(transitionPatch(runtimeState, theme, nextPatch), { immediate: true });
}

export function resetStudioTheme(theme: ThemeName, root: HTMLElement = document.documentElement): void {
  for (const spec of STUDIO_TOKENS) {
    root.style.removeProperty(spec.name);
  }
  appliedNames = new Set();
  const current = runtimeState.patches[theme];
  if (!current || Object.keys(current).length === 0) {
    if (appliedTheme === theme) applyThemeStudioNow(theme, root);
    return;
  }
  commitState(transitionPatch(runtimeState, theme, {}), { immediate: true });
}

export function undoStudio(theme: ThemeName): void {
  commitState(transitionUndo(runtimeState, theme), { immediate: true });
}

export function redoStudio(theme: ThemeName): void {
  commitState(transitionRedo(runtimeState, theme), { immediate: true });
}

export function setAbCompareOriginal(original: boolean): void {
  if (runtimeState.abCompareOriginal === original) return;
  commitState({ ...runtimeState, abCompareOriginal: original }, { immediate: true });
}

export function saveStudioSnapshot(theme: ThemeName, name: string): ThemeSnapshot | null {
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName) return null;
  const patch = { ...(runtimeState.patches[theme] ?? {}) };
  const now = Date.now();
  const snap: ThemeSnapshot = {
    id: `snap-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    theme,
    patch,
    createdAt: now,
    updatedAt: now,
  };
  commitState(
    { ...runtimeState, snapshots: [snap, ...runtimeState.snapshots] },
    { immediate: true, syncSnapshots: true },
  );
  return snap;
}

export function loadStudioSnapshot(snapshotId: string): ThemeSnapshot | null {
  const snap = runtimeState.snapshots.find((s) => s.id === snapshotId);
  if (!snap) return null;
  const next = transitionPatch(runtimeState, snap.theme, { ...snap.patch });
  commitState(next, { immediate: true });
  return snap;
}

export function renameStudioSnapshot(snapshotId: string, nextName: string): void {
  const clean = nextName.trim().slice(0, 60);
  if (!clean) return;
  const nextSnapshots = runtimeState.snapshots.map((s) =>
    s.id === snapshotId ? { ...s, name: clean, updatedAt: Date.now() } : s,
  );
  commitState({ ...runtimeState, snapshots: nextSnapshots }, { syncSnapshots: true });
}

export function deleteStudioSnapshot(snapshotId: string): void {
  const nextSnapshots = runtimeState.snapshots.filter((s) => s.id !== snapshotId);
  commitState({ ...runtimeState, snapshots: nextSnapshots }, { syncSnapshots: true });
}

/** 仅供测试重置运行时单例状态。 */
export function resetStudioRuntimeForTest(root?: HTMLElement): void {
  if (root) {
    for (const name of appliedNames) root.style.removeProperty(name);
  }
  appliedNames = new Set();
  appliedTheme = null;
  patchStorage.remove();
  snapshotStorage.remove();
  runtimeState = {
    patches: {},
    history: {},
    abCompareOriginal: false,
    snapshots: [],
  };
  emit();
}
