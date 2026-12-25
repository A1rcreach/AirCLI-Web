import { useCallback, useMemo } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery, type QueryKey, type UseQueryOptions, type UseQueryResult } from "@tanstack/react-query";
import { useNodeScope } from "../node-scope";
import { LOCAL_HOST_ID } from "../primitive/local-host";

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

export type DomainPlaceholderData<T> = (
  previousData: T | undefined,
  previousQuery?: { queryKey: QueryKey },
) => T | undefined;

export interface DomainQueryOptions<T = unknown> {
  enabled?: boolean;
  /** 固定间隔，或按查询状态决定的函数（TanStack Query v5）：返回 false 停止轮询 */
  refetchInterval?: UseQueryOptions<T, Error, T, QueryKey>["refetchInterval"];
  staleTime?: number;
  /** 可选占位数据回调（如从列表缓存秒出详情首帧，避免切页闪出骨架屏）；未传时 Hub 默认 keepPreviousData、Host 默认同节点保留 */
  placeholderData?: DomainPlaceholderData<T>;
}

function hostNodeSegment(key: QueryKey | undefined): string | null {
  if (!Array.isArray(key) || key[0] !== "host" || typeof key[1] !== "string") return null;
  return key[1];
}

/**
 * 宿主机域占位数据守卫：仅当上一个查询的 queryKey 同属目标节点时保留上一份数据；
 * 切换节点时返回 undefined，强制进入真实 loading/skeleton 状态，杜绝旧节点数据串扰新节点。
 */
export function keepPreviousDataWithinNode(
  targetNodeId: string | null,
): <TData>(previousData: TData | undefined, previousQuery?: { queryKey: QueryKey }) => TData | undefined {
  const expected = targetNodeId ?? LOCAL_HOST_ID;
  return (previousData, previousQuery) => {
    if (previousData === undefined) return undefined;
    return hostNodeSegment(previousQuery?.queryKey) === expected ? previousData : undefined;
  };
}

function defaultPlaceholderDataForKey(
  queryKey: QueryKey,
): <TData>(previousData: TData | undefined, previousQuery?: { queryKey: QueryKey }) => TData | undefined {
  const nodeSeg = hostNodeSegment(queryKey);
  if (nodeSeg === null) return keepPreviousData;
  return (previousData, previousQuery) => {
    if (previousData === undefined) return undefined;
    return hostNodeSegment(previousQuery?.queryKey) === nodeSeg ? previousData : undefined;
  };
}

/**
 * 统一的控制面（Hub）查询 Hook：
 * queryKey 必须来自 src/api/keys.ts 的工厂（完整 key，不再隐式补前缀）。
 * 默认开启 keepPreviousData（宿主机 key 自动按节点隔离）避免刷新或筛选切换时闪烁骨架屏，并提供引用稳定的 reload()。
 */
export function useDomainQuery<T>(
  queryKey: QueryKey,
  queryFn: (signal: AbortSignal) => Promise<T>,
  options: DomainQueryOptions<T> = {},
): DomainQueryResult<T> {
  const customPlaceholder = options.placeholderData;
  const fallbackPlaceholder = defaultPlaceholderDataForKey(queryKey);
  const q = useQuery<T>({
    queryKey,
    queryFn: ({ signal }) => queryFn(signal),
    placeholderData: (previousData, previousQuery) =>
      (customPlaceholder
        ? customPlaceholder(previousData as T | undefined, previousQuery)
        : fallbackPlaceholder(previousData, previousQuery)) as typeof previousData,
    enabled: options.enabled,
    refetchInterval: options.refetchInterval,
    staleTime: options.staleTime,
  });

  const { refetch } = q;
  const reload = useCallback(() => {
    void refetch();
  }, [refetch]);

  return { ...q, reload };
}

/**
 * 统一的宿主机域查询 Hook：
 * domainKey 是 src/api/keys.ts 中的宿主机域工厂函数，由本 Hook 注入全局选中的 nodeId，
 * 确保切换远端 Spoke 时缓存与 placeholderData 均严格隔离、不串数据。
 */
export function useHostQuery<T>(
  domainKey: (nodeId: string | null) => QueryKey,
  queryFn: (signal: AbortSignal) => Promise<T>,
  options: DomainQueryOptions<T> = {},
): DomainQueryResult<T> {
  const { nodeId } = useNodeScope();
  const expected = nodeId ?? LOCAL_HOST_ID;
  const customPlaceholder = options.placeholderData;
  const placeholderData: DomainPlaceholderData<T> = customPlaceholder
    ? (previousData, previousQuery) => {
        const sameNodePrev =
          previousData !== undefined && hostNodeSegment(previousQuery?.queryKey) === expected
            ? previousData
            : undefined;
        return customPlaceholder(sameNodePrev, sameNodePrev !== undefined ? previousQuery : undefined);
      }
    : keepPreviousDataWithinNode(nodeId);

  return useDomainQuery(domainKey(nodeId), queryFn, { ...options, placeholderData });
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
    placeholderData: defaultPlaceholderDataForKey(queryKey),
  });

  const data = useMemo(
    () => (q.data ? q.data.pages.flatMap((p) => p.items) : undefined),
    [q.data],
  );

  const { refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = q;

  const reload = useCallback(() => {
    void refetch();
  }, [refetch]);

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return {
    isPending: q.isPending,
    isError: q.isError && data === undefined,
    error: q.error,
    data,
    hasMore: Boolean(hasNextPage),
    loadingMore: isFetchingNextPage,
    moreError: q.isFetchNextPageError ? q.error : undefined,
    loadMore,
    reload,
  };
}
