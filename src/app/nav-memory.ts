import { useSyncExternalStore } from "react";
import { STORAGE_KEYS, createStorageStore, jsonCodec } from "../primitive/storage";

/**
 * 导航本地记忆：固定收藏（Pinned）与最近访问（Recent），供命令面板快捷直达。
 * 纯本机前端偏好，经 src/primitive/storage 持久化，绝不向后端写入任何未登记 setting key。
 */

export const PINNED_STORAGE_KEY = STORAGE_KEYS.navPinned;
export const RECENT_STORAGE_KEY = STORAGE_KEYS.navRecent;

export const PINNED_MAX = 8;
export const RECENT_MAX = 6;

export type NavShortcutKind = "module" | "service" | "host" | "cert" | "site" | "page";

export interface NavShortcutEntry {
  /** 规范路径（如 "/hosts/local/services"、"/hosts/n1"、"/governance/identity"） */
  path: string;
  /** 展示标题 */
  label: string;
  /** 所属模块 id */
  moduleId?: string;
  /** 条目类型 */
  kind?: NavShortcutKind;
  /** 记录时间戳（ms） */
  visitedAt: number;
}

const NO_ENTRIES: readonly NavShortcutEntry[] = [];

function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return "/";
  return trimmed.length > 1 && trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
}

function parseEntryList(parsed: unknown, limit: number): readonly NavShortcutEntry[] | undefined {
  if (!Array.isArray(parsed)) return undefined;
  const seen = new Set<string>();
  const out: NavShortcutEntry[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.path !== "string" || typeof obj.label !== "string") continue;
    const path = normalizePath(obj.path);
    const label = obj.label.trim();
    if (!label || seen.has(path)) continue;
    seen.add(path);
    out.push({
      path,
      label,
      moduleId: typeof obj.moduleId === "string" ? obj.moduleId : undefined,
      kind: typeof obj.kind === "string" ? (obj.kind as NavShortcutKind) : undefined,
      visitedAt: typeof obj.visitedAt === "number" && Number.isFinite(obj.visitedAt) ? obj.visitedAt : 0,
    });
    if (out.length >= limit) break;
  }
  return out;
}

const pinnedStore = createStorageStore<readonly NavShortcutEntry[]>({
  key: PINNED_STORAGE_KEY,
  fallback: NO_ENTRIES,
  codec: jsonCodec({ validate: (v) => parseEntryList(v, PINNED_MAX) }),
});
const recentStore = createStorageStore<readonly NavShortcutEntry[]>({
  key: RECENT_STORAGE_KEY,
  fallback: NO_ENTRIES,
  codec: jsonCodec({ validate: (v) => parseEntryList(v, RECENT_MAX) }),
});

function subscribeNavMemory(listener: () => void): () => void {
  const offs = [pinnedStore, recentStore].map((s) => s.subscribe(listener));
  return () => {
    for (const off of offs) off();
  };
}

export function readPinned(): readonly NavShortcutEntry[] {
  return pinnedStore.get();
}

export function isPathPinned(path: string): boolean {
  const norm = normalizePath(path);
  return readPinned().some((e) => e.path === norm);
}

export function togglePin(entry: Omit<NavShortcutEntry, "visitedAt"> & { visitedAt?: number }): boolean {
  const path = normalizePath(entry.path);
  const label = entry.label.trim();
  if (!label) return false;
  const current = readPinned();
  const exists = current.some((e) => e.path === path);
  const next: NavShortcutEntry[] = exists
    ? current.filter((e) => e.path !== path)
    : [
        {
          path,
          label,
          moduleId: entry.moduleId,
          kind: entry.kind,
          visitedAt: entry.visitedAt ?? Date.now(),
        },
        ...current,
      ].slice(0, PINNED_MAX);
  pinnedStore.set(next);
  return !exists;
}

export function unpinPath(path: string): void {
  const norm = normalizePath(path);
  const current = readPinned();
  if (!current.some((e) => e.path === norm)) return;
  pinnedStore.set(current.filter((e) => e.path !== norm));
}

export function readRecent(): readonly NavShortcutEntry[] {
  return recentStore.get();
}

export function recordRecent(entry: Omit<NavShortcutEntry, "visitedAt"> & { visitedAt?: number }): void {
  const path = normalizePath(entry.path);
  const label = entry.label.trim();
  if (!label) return;
  const current = readRecent();
  const first = current[0];
  if (first && first.path === path && first.label === label) return;
  const next: NavShortcutEntry[] = [
    {
      path,
      label,
      moduleId: entry.moduleId,
      kind: entry.kind,
      visitedAt: entry.visitedAt ?? Date.now(),
    },
    ...current.filter((e) => e.path !== path),
  ].slice(0, RECENT_MAX);
  recentStore.set(next);
}

export function usePinnedNav(): readonly NavShortcutEntry[] {
  return useSyncExternalStore(subscribeNavMemory, readPinned, readPinned);
}

export function useRecentNav(): readonly NavShortcutEntry[] {
  return useSyncExternalStore(subscribeNavMemory, readRecent, readRecent);
}

/** 仅供测试：清掉内存缓存 */
export function resetNavMemory(): void {
  pinnedStore.reload();
  recentStore.reload();
}
