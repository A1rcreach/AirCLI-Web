import type { MaterialTier } from "../../primitive/theme/types";
import { STORAGE_KEYS, createStorageStore, jsonCodec, type StorageBackend } from "../../primitive/storage";
import { useStorageValue } from "../storage";
import type { PerfPrefs } from "./types";
import { DEFAULT_PERF_HUD_PLACEMENT, parseHudPlacement } from "./hudPlacement";

export const PERF_PREFS_STORAGE_KEY = STORAGE_KEYS.perfPrefs;

export const DEFAULT_PERF_PREFS: PerfPrefs = {
  hudEnabled: false,
  autoDowngrade: true,
  manualTierOverride: null,
  hudPlacement: DEFAULT_PERF_HUD_PLACEMENT,
  hudMinimized: false,
};

function isMaterialTier(v: unknown): v is MaterialTier {
  return v === 0 || v === 1 || v === 2;
}

/** 逐字段容错：非法字段各自回落默认 */
function normalizePerfPrefs(parsed: unknown): PerfPrefs | undefined {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
  const obj = parsed as Partial<Record<keyof PerfPrefs, unknown>>;
  return {
    hudEnabled: typeof obj.hudEnabled === "boolean" ? obj.hudEnabled : DEFAULT_PERF_PREFS.hudEnabled,
    autoDowngrade: typeof obj.autoDowngrade === "boolean" ? obj.autoDowngrade : DEFAULT_PERF_PREFS.autoDowngrade,
    manualTierOverride:
      obj.manualTierOverride === null || isMaterialTier(obj.manualTierOverride)
        ? obj.manualTierOverride
        : DEFAULT_PERF_PREFS.manualTierOverride,
    hudPlacement: parseHudPlacement(obj.hudPlacement),
    hudMinimized: typeof obj.hudMinimized === "boolean" ? obj.hudMinimized : DEFAULT_PERF_PREFS.hudMinimized,
  };
}

const perfCodec = jsonCodec<PerfPrefs>({ validate: normalizePerfPrefs });

function makeStore(backend?: StorageBackend | null) {
  return createStorageStore<PerfPrefs>({
    key: PERF_PREFS_STORAGE_KEY,
    fallback: DEFAULT_PERF_PREFS,
    codec: perfCodec,
    ...(backend !== undefined ? { backend } : {}),
  });
}

const perfStore = makeStore();

export function loadPerfPrefs(storage?: StorageBackend | null): PerfPrefs {
  if (storage === undefined) return perfStore.get();
  return storage ? makeStore(storage).get() : { ...DEFAULT_PERF_PREFS };
}

export function savePerfPrefs(prefs: PerfPrefs, storage?: StorageBackend | null): void {
  if (storage === undefined) perfStore.set(prefs);
  else if (storage) makeStore(storage).set(prefs);
}

export function getPerfPrefs(): PerfPrefs {
  return perfStore.get();
}

export function updatePerfPrefs(patch: Partial<PerfPrefs>, storage?: StorageBackend | null): PerfPrefs {
  const next: PerfPrefs = { ...perfStore.get(), ...patch };
  if (storage === undefined) {
    perfStore.set(next);
  } else {
    savePerfPrefs(next, storage);
    perfStore.reload();
    perfStore.set(next);
  }
  return next;
}

/** 测试隔离用：重置内存缓存并重新从 storage 读取。 */
export function resetPerfPrefsCache(storage?: StorageBackend | null): PerfPrefs {
  perfStore.reload();
  if (storage !== undefined) {
    const loaded = loadPerfPrefs(storage);
    perfStore.set(loaded);
  }
  return perfStore.get();
}

export function usePerfPrefs(): PerfPrefs {
  return useStorageValue(perfStore);
}
