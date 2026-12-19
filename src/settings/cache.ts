import { STORAGE_KEYS, createStorageStore, jsonCodec, type StorageBackend } from "../primitive/storage";
import type { Catalog, SettingsSnapshot } from "./catalog";

/** 唯一的本地缓存键：只为首屏与离线，不算一层，与服务端不一致时整体替换。 */
export const SETTINGS_CACHE_KEY = STORAGE_KEYS.settingsCache;

export interface SettingsCache {
  catalog: Catalog;
  snapshot: SettingsSnapshot;
}

const settingsCacheCodec = jsonCodec<SettingsCache | null>({
  validate: (parsed) => {
    if (!parsed || typeof parsed !== "object") return undefined;
    const p = parsed as Partial<SettingsCache>;
    if (!p.catalog?.items || !p.snapshot?.account) return undefined;
    return p as SettingsCache;
  },
});

const browserCacheStore = createStorageStore<SettingsCache | null>({
  key: SETTINGS_CACHE_KEY,
  fallback: null,
  codec: settingsCacheCodec,
});

function storeFor(storage: StorageBackend | null | undefined) {
  if (storage === undefined) return browserCacheStore;
  return createStorageStore<SettingsCache | null>({
    key: SETTINGS_CACHE_KEY,
    fallback: null,
    codec: settingsCacheCodec,
    backend: storage,
  });
}

/** 不传 storage 时读取浏览器 localStorage（经统一存储原语）；传入时读取指定后端 */
export function readSettingsCache(storage?: StorageBackend | null): SettingsCache | undefined {
  return storeFor(storage).get() ?? undefined;
}

export function writeSettingsCache(storage: StorageBackend | null | undefined, cache: SettingsCache): void {
  storeFor(storage).set(cache);
}
