import type { Catalog, SettingsSnapshot } from "./catalog";

/** 唯一的本地缓存键：只为首屏与离线，不算一层，与服务端不一致时整体替换。 */
export const SETTINGS_CACHE_KEY = "aircreach.settings";

export interface SettingsCache {
  catalog: Catalog;
  snapshot: SettingsSnapshot;
}

export function readSettingsCache(storage: Pick<Storage, "getItem"> | undefined): SettingsCache | undefined {
  try {
    const raw = storage?.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<SettingsCache>;
    if (!parsed.catalog?.items || !parsed.snapshot?.account) return undefined;
    return parsed as SettingsCache;
  } catch {
    return undefined;
  }
}

export function writeSettingsCache(storage: Pick<Storage, "setItem"> | undefined, cache: SettingsCache): void {
  try {
    storage?.setItem(SETTINGS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // 存储满或被禁用：缓存只是加速，忽略
  }
}
