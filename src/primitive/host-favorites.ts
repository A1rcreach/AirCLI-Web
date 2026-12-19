import { useSyncExternalStore } from "react";
import { STORAGE_KEYS, createStorageStore, jsonCodec } from "./storage";

/**
 * 主机收藏置顶列表：在主机切换器与全局态势墙中置顶常用主机。
 * 经 src/primitive/storage 持久化并支持跨标签同步。
 */
export const HOST_FAVORITES_STORAGE_KEY = STORAGE_KEYS.hostFavorites;

const EMPTY: readonly string[] = [];

function parseHostIds(parsed: unknown): readonly string[] | undefined {
  if (!Array.isArray(parsed)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of parsed) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

const favoritesStore = createStorageStore<readonly string[]>({
  key: HOST_FAVORITES_STORAGE_KEY,
  fallback: EMPTY,
  codec: jsonCodec({ validate: parseHostIds }),
});

export function readFavoriteHosts(): readonly string[] {
  return favoritesStore.get();
}

export function isHostFavorite(hostId: string): boolean {
  return readFavoriteHosts().includes(hostId);
}

export function toggleFavoriteHost(hostId: string): boolean {
  const id = hostId.trim();
  if (!id) return false;
  const current = readFavoriteHosts();
  const exists = current.includes(id);
  const next = exists ? current.filter((x) => x !== id) : [id, ...current];
  favoritesStore.set(next);
  return !exists;
}

export function useFavoriteHosts(): readonly string[] {
  return useSyncExternalStore(favoritesStore.subscribe, favoritesStore.get, favoritesStore.get);
}

/** 仅供测试：重载内存缓存 */
export function resetFavoriteHosts(): void {
  favoritesStore.reload();
}
