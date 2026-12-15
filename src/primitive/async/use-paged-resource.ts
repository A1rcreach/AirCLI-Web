import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useResource, type LiveResource } from "./use-resource";

/** 一页结果：next 是取下一页的游标，null 表示到头了。 */
export interface Page<T> {
  items: readonly T[];
  next: string | null;
}

export type PagedResource<T> = LiveResource<readonly T[]> & {
  /** 还有没读的页 */
  hasMore: boolean;
  /** 正在读下一页 */
  loadingMore: boolean;
  /** 读下一页失败的原因（已读到的页不受影响，再调 loadMore 重试） */
  moreError: unknown;
  loadMore: () => void;
};

interface Extra<T> {
  /** 这些后续页属于哪一份第一页；第一页重读后它们作废 */
  base: Page<T>;
  items: readonly T[];
  next: string | null;
  loading: boolean;
  error?: unknown;
}

/**
 * 游标翻页的读取：依赖变化或 reload() 时重读第一页并丢掉后续页，loadMore() 接着读下一页并追加。
 * 游标只对产生它的那组条件有效，所以 load 用到的条件必须都在 deps 里；deps 变化即从头读。
 */
export function usePagedResource<T>(load: (cursor: string | null, signal: AbortSignal) => Promise<Page<T>>, deps: readonly unknown[]): PagedResource<T> {
  const first = useResource((signal) => load(null, signal), deps);
  const [extra, setExtra] = useState<Extra<T> | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const base = first.status === "loading" ? undefined : first.status === "ready" ? first.data : first.data;
  const mine = extra && extra.base === base ? extra : null;

  const loadMore = useCallback(() => {
    if (!base) return;
    const cursor = mine ? mine.next : base.next;
    if (cursor === null || mine?.loading) return;
    abort.current?.abort();
    const aborter = new AbortController();
    abort.current = aborter;
    setExtra({ base, items: mine?.items ?? [], next: cursor, loading: true });
    load(cursor, aborter.signal).then(
      (page) => {
        if (aborter.signal.aborted) return;
        setExtra((prev) => (prev?.base === base ? { base, items: [...prev.items, ...page.items], next: page.next, loading: false } : prev));
      },
      (error: unknown) => {
        if (aborter.signal.aborted) return;
        setExtra((prev) => (prev?.base === base ? { ...prev, loading: false, error } : prev));
      },
    );
    // load 每次渲染都是新函数，调用时取最新的；条件变化已经让 base 换了一份
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, mine]);

  const items = useMemo(() => (base ? [...base.items, ...(mine?.items ?? [])] : undefined), [base, mine]);
  const paging = {
    hasMore: Boolean(base) && (mine ? mine.next !== null : base?.next != null),
    loadingMore: mine?.loading ?? false,
    moreError: mine?.error,
    loadMore,
  };
  if (first.status === "loading" || items === undefined) return { status: "loading", reload: first.reload, ...paging };
  if (first.status === "error") return { status: "error", error: first.error, data: items, reload: first.reload, ...paging };
  return { status: "ready", data: items, refreshing: first.refreshing, reload: first.reload, ...paging };
}
