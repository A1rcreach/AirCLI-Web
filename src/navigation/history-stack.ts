import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { toRouterPath, type RoutePath } from "./paths";

export interface RouteHistoryEntry {
  readonly pathname: string;
  readonly href: string;
  readonly title?: string;
  readonly historyIdx?: number;
}

export interface RouteHistoryPreview {
  readonly pathname: string;
  readonly title?: string;
}

export interface RouteHistorySnapshot {
  readonly canGoBack: boolean;
  readonly previousEntry: RouteHistoryPreview | null;
}

export interface BackNavigationPlan {
  readonly target: RouteHistoryEntry;
  /** 若浏览器历史游标连续且可安全回退，返回负数步长（如 -1 或跳过同路径 query 变更的 -3）；否则 null */
  readonly delta: number | null;
}

function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname || "/";
}

function readHistoryIndex(state: unknown): number | undefined {
  if (state && typeof state === "object" && "__TSR_index" in state) {
    const idx = (state as { readonly __TSR_index?: unknown }).__TSR_index;
    if (typeof idx === "number" && Number.isFinite(idx)) return idx;
  }
  return undefined;
}

export interface RouteHistoryStore {
  sync(pathname: string, href: string, historyIdx?: number): void;
  updateTopTitle(pathname: string, title: string | undefined): void;
  getBackPlan(): BackNavigationPlan | null;
  popTop(): RouteHistoryEntry | null;
  getEntries(): readonly RouteHistoryEntry[];
  getSnapshot(): RouteHistorySnapshot;
  subscribe(listener: () => void): () => void;
  reset(): void;
}

const EMPTY_SNAPSHOT: RouteHistorySnapshot = Object.freeze({
  canGoBack: false,
  previousEntry: null,
});

/**
 * 轻量站内路由历史栈（纯状态机，零 DOM/框架耦合）：
 * - 通过历史游标识别浏览器后退 / goBack 的 POP 语义并出栈，杜绝 A↔B 死循环；
 * - 同一 pathname 仅 query/search 变化时原地替换栈顶，避免搜索/筛选污染返回栈；
 * - 最多保留 maxEntries 条，绝不把用户退到站外。
 */
export function createRouteHistoryStore(maxEntries = 30): RouteHistoryStore {
  let entries: RouteHistoryEntry[] = [];
  let snapshot: RouteHistorySnapshot = EMPTY_SNAPSHOT;
  const listeners = new Set<() => void>();

  const recomputeSnapshot = () => {
    const nextCanGoBack = entries.length >= 2;
    const prev = nextCanGoBack ? entries[entries.length - 2] : undefined;
    const nextPrev: RouteHistoryPreview | null = prev
      ? { pathname: prev.pathname, title: prev.title }
      : null;

    if (
      snapshot.canGoBack === nextCanGoBack &&
      snapshot.previousEntry?.pathname === nextPrev?.pathname &&
      snapshot.previousEntry?.title === nextPrev?.title
    ) {
      return;
    }

    snapshot = Object.freeze({
      canGoBack: nextCanGoBack,
      previousEntry: nextPrev ? Object.freeze(nextPrev) : null,
    });

    for (const listener of listeners) {
      listener();
    }
  };

  return {
    sync(rawPathname, href, historyIdx) {
      const pathname = normalizePathname(rawPathname);
      if (entries.length === 0) {
        entries = [{ pathname, href, historyIdx }];
        recomputeSnapshot();
        return;
      }

      const top = entries[entries.length - 1];
      if (!top) return;
      // 同路径仅查询串/锚点变化：原地更新栈顶，保留已解析标题
      if (top.pathname === pathname) {
        entries = [
          ...entries.slice(0, -1),
          { ...top, href, historyIdx: historyIdx ?? top.historyIdx },
        ];
        return;
      }

      // 历史游标回退：识别为 POP 并裁剪到目标层级，防止 A↔B 死循环
      if (
        historyIdx !== undefined &&
        top.historyIdx !== undefined &&
        historyIdx < top.historyIdx
      ) {
        let matchIdx = -1;
        for (let i = entries.length - 2; i >= 0; i -= 1) {
          if (entries[i]?.pathname === pathname) {
            matchIdx = i;
            break;
          }
        }
        if (matchIdx >= 0) {
          const matched = entries[matchIdx];
          if (!matched) return;
          entries = [
            ...entries.slice(0, matchIdx),
            { ...matched, href, historyIdx },
          ];
        } else {
          entries = [{ pathname, href, historyIdx }];
        }
        recomputeSnapshot();
        return;
      }

      // 普通站内 PUSH
      const next = [...entries, { pathname, href, historyIdx }];
      entries = next.length > maxEntries ? next.slice(next.length - maxEntries) : next;
      recomputeSnapshot();
    },

    updateTopTitle(rawPathname, title) {
      const trimmed = title?.trim();
      if (!trimmed || entries.length === 0) return;
      const pathname = normalizePathname(rawPathname);
      const top = entries[entries.length - 1];
      if (!top || top.pathname !== pathname || top.title === trimmed) return;
      entries = [...entries.slice(0, -1), { ...top, title: trimmed }];
      recomputeSnapshot();
    },

    getBackPlan() {
      if (entries.length < 2) return null;
      const top = entries[entries.length - 1];
      const target = entries[entries.length - 2];
      if (!top || !target) return null;
      const delta =
        target.historyIdx !== undefined &&
        top.historyIdx !== undefined &&
        target.historyIdx < top.historyIdx
          ? target.historyIdx - top.historyIdx
          : null;
      return { target, delta };
    },

    popTop() {
      if (entries.length < 2) return null;
      entries = entries.slice(0, -1);
      recomputeSnapshot();
      return entries[entries.length - 1] ?? null;
    },

    getEntries() {
      return entries;
    },

    getSnapshot() {
      return snapshot;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    reset() {
      entries = [];
      snapshot = EMPTY_SNAPSHOT;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

export const routeHistoryStore = createRouteHistoryStore();

export interface UseRouteHistoryResult {
  readonly canGoBack: boolean;
  readonly previousEntry: RouteHistoryPreview | null;
  readonly goBack: (fallbackTo?: RoutePath) => void;
}

/**
 * 订阅站内路由栈，并在渲染时回填当前页标题（通常来自面包屑末级）。
 * goBack 优先按站内历史回退，无站内上一页时安全回落至 fallbackTo（默认 /overview）。
 */
export function useRouteHistory(currentTitle?: string): UseRouteHistoryResult {
  const router = useRouter();
  const pathname = useRouterState({
    select: (s) => s.location.pathname,
  });
  const href = useRouterState({ select: (s) => s.location.href });
  const historyIdx = useRouterState({ select: (s) => readHistoryIndex(s.location.state) });

  useEffect(() => {
    routeHistoryStore.sync(pathname, href, historyIdx);
    if (currentTitle) {
      routeHistoryStore.updateTopTitle(pathname, currentTitle);
    }
  }, [pathname, href, historyIdx, currentTitle]);

  const snapshot = useSyncExternalStore(
    routeHistoryStore.subscribe,
    routeHistoryStore.getSnapshot,
    routeHistoryStore.getSnapshot,
  );

  const goBack = useCallback(
    (fallbackTo: RoutePath = "/overview") => {
      const plan = routeHistoryStore.getBackPlan();
      if (plan) {
        if (plan.delta !== null && plan.delta < 0) {
          router.history.go(plan.delta);
          return;
        }
        routeHistoryStore.popTop();
        void router.navigate({ to: plan.target.href as never, replace: true });
        return;
      }
      void router.navigate({ to: toRouterPath(fallbackTo) as never });
    },
    [router],
  );

  return {
    canGoBack: snapshot.canGoBack,
    previousEntry: snapshot.previousEntry,
    goBack,
  };
}
