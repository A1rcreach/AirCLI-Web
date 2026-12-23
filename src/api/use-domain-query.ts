import { useCallback, useMemo } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery, type QueryKey, type UseQueryOptions, type UseQueryResult } from "@tanstack/react-query";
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

export interface DomainQueryOptions<T = unknown> {
  enabled?: boolean;
  /** 固定间隔，或按查询状态决定的函数（TanStack Query v5）：返回 false 停止轮询 */
  refetchInterval?: UseQueryOptions<T, Error, T, QueryKey>["refetchInterval"];
  staleTime?: number;
  /** 可选占位数据（如从列表缓存秒出详情首帧，避免切页闪出骨架屏）；未传时默认 keepPreviousData */
  placeholderData?: UseQueryOptions<T, Error, T>["placeholderData"];
}

/**
 * 统一的控制面（Hub）查询 Hook：
 * queryKey 必须来自 src/api/keys.ts 的工厂（完整 key，不再隐式补前缀）。
 * 默认开启 keepPreviousData 避免刷新或筛选切换时闪烁骨架屏，并提供便捷 reload()。
 */
export function useDomainQuery<T>(
  queryKey: QueryKey,
  queryFn: (signal: AbortSignal) => Promise<T>,
  options: DomainQueryOptions<T> = {},
): DomainQueryResult<T> {
  const q = useQuery<T>({
    queryKey,
    queryFn: ({ signal }) => queryFn(signal),
    placeholderData: options.placeholderData ?? keepPreviousData,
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
 * domainKey 是 src/api/keys.ts 中的宿主机域工厂函数，由本 Hook 注入全局选中的 nodeId，
 * 确保切换远端 Spoke 时缓存自动隔离且不串数据。
 */
export function useHostQuery<T>(
  domainKey: (nodeId: string | null) => QueryKey,
  queryFn: (signal: AbortSignal) => Promise<T>,
  options: DomainQueryOptions<T> = {},
): DomainQueryResult<T> {
  const { nodeId } = useNodeScope();
  return useDomainQuery(domainKey(nodeId), queryFn, options);
}

/**
 * 统一的游标分页查询 Hook（基于 React Query useInfiniteQuery）：
 * 保留已读页，提供 hasMore / loadingMore / moreError / loadMore / reload。
 */
export function usePagedDomainQuery<T>(
  queryKey: QueryKey,
  fetchPage: (cursor: string | null, signal: AbortSignal) => Promise<{ items: readonly T[]; next: string | null }>,
): PagedDomainResult<T> {
  const q = useInfiniteQuery({
    queryKey,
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
