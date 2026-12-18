import { useCallback, useMemo } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery, type QueryKey, type UseQueryResult } from "@tanstack/react-query";
import { useNodeScope } from "../node-scope";

export type DomainQueryResult<T> = UseQueryResult<T> & {
  reload: () => void;
};

export interface Page<T> {
  items: readonly T[];
  next: string | null;
}

export interface PagedDomainResult<T> {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  data: readonly T[] | undefined;
  hasMore: boolean;
  loadingMore: boolean;
  moreError: unknown;
  loadMore: () => void;
  reload: () => void;
}

export interface DomainQueryOptions {
  enabled?: boolean;
  refetchInterval?: number | false;
  staleTime?: number;
}

/**
 * 统一的控制面（Hub）查询 Hook：
 * 默认开启 keepPreviousData 避免刷新或筛选切换时闪烁骨架屏，并提供便捷 reload()。
 */
export function useDomainQuery<T>(
  queryKey: QueryKey,
  queryFn: (signal: AbortSignal) => Promise<T>,
  options: DomainQueryOptions = {},
): DomainQueryResult<T> {
  const fullKey: QueryKey = queryKey[0] === "host" || queryKey[0] === "hub" ? queryKey : ["hub", ...queryKey];
  const q = useQuery<T>({
    queryKey: fullKey,
    queryFn: ({ signal }) => queryFn(signal),
    placeholderData: keepPreviousData,
    enabled: options.enabled,
    refetchInterval: options.refetchInterval,
    staleTime: options.staleTime,
  });

  const reload = useCallback(() => {
    void q.refetch();
  }, [q]);

  return Object.assign(q, { reload });
}

/**
 * 统一的宿主机域查询 Hook：
 * 自动将全局选中的 nodeId 注入 QueryKey 前缀 ["host", nodeId ?? "local", ...]，
 * 确保切换远端 Spoke 时缓存自动隔离且不串数据。
 */
export function useHostQuery<T>(
  domainKey: QueryKey,
  queryFn: (signal: AbortSignal) => Promise<T>,
  options: DomainQueryOptions = {},
): DomainQueryResult<T> {
  const { nodeId } = useNodeScope();
  return useDomainQuery(["host", nodeId ?? "local", ...domainKey], queryFn, options);
}

/**
 * 统一的游标分页查询 Hook（基于 React Query useInfiniteQuery）：
 * 保留已读页，提供 hasMore / loadingMore / moreError / loadMore / reload。
 */
export function usePagedDomainQuery<T>(
  queryKey: QueryKey,
  fetchPage: (cursor: string | null, signal: AbortSignal) => Promise<{ items: readonly T[]; next: string | null }>,
): PagedDomainResult<T> {
  const fullKey: QueryKey = queryKey[0] === "host" || queryKey[0] === "hub" ? queryKey : ["hub", ...queryKey];
  const q = useInfiniteQuery({
    queryKey: fullKey,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => fetchPage(pageParam, signal),
    getNextPageParam: (lastPage) => lastPage.next ?? undefined,
    placeholderData: keepPreviousData,
  });

  const data = useMemo(
    () => (q.data ? q.data.pages.flatMap((p) => p.items) : undefined),
    [q.data],
  );

  const reload = useCallback(() => {
    void q.refetch();
  }, [q]);

  const loadMore = useCallback(() => {
    if (q.hasNextPage && !q.isFetchingNextPage) {
      void q.fetchNextPage();
    }
  }, [q]);

  return {
    isPending: q.isPending,
    isError: q.isError && data === undefined,
    error: q.error,
    data,
    hasMore: Boolean(q.hasNextPage),
    loadingMore: q.isFetchingNextPage,
    moreError: q.isFetchNextPageError ? q.error : undefined,
    loadMore,
    reload,
  };
}
