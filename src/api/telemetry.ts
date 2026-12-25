import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  NodeTelemetrySnapshot,
  NodeTelemetryTopResult,
  TelemetrySeriesPoint,
} from "../contract/contract";
import { ControlError } from "../control/transport";
import { useAppClient } from "./client-context";
import { queryKeys } from "./keys";

export type TelemetryResolution = "raw" | "1m" | "10m";

/**
 * 订阅全集群最新实时遥测（先用 node.telemetry.latest 播种，再由 SSE 流推送更新）。
 */
export function useTelemetryCluster(enabled = true): readonly NodeTelemetrySnapshot[] {
  const client = useAppClient();
  const { data: initial } = useQuery({
    queryKey: queryKeys.hub.fleet.telemetryLatest,
    queryFn: () => client.call("node.telemetry.latest"),
    enabled,
    staleTime: 10_000,
  });

  useEffect(() => {
    if (initial?.length) client.telemetry.seed(initial);
  }, [initial, client]);

  // useSyncExternalStore 以 subscribe 的引用判断是否重新订阅；引用每次渲染都变会反复退订 / 重订，最后一个订阅者退订时会断开 SSE，随后又重连
  const subscribeAll = useCallback((cb: () => void) => (enabled ? client.telemetry.subscribeAll(cb) : () => {}), [client, enabled]);

  return useSyncExternalStore(
    subscribeAll,
    () => client.telemetry.latestAll(),
    () => client.telemetry.latestAll(),
  );
}

/**
 * 订阅单节点实时快照 + 历史序列（<=15m raw / <=48h 1m / >48h 10m 自动路由）。
 */
export function useNodeTelemetry(
  nodeId: string,
  windowMinutes = 15,
): {
  latest: NodeTelemetrySnapshot | undefined;
  series: readonly TelemetrySeriesPoint[];
  resolution: TelemetryResolution;
  loading: boolean;
} {
  const client = useAppClient();

  const { data: latestSeed } = useQuery({
    queryKey: queryKeys.hub.fleet.telemetryLatest,
    queryFn: () => client.call("node.telemetry.latest"),
    enabled: Boolean(nodeId),
    staleTime: 10_000,
  });

  useEffect(() => {
    if (Array.isArray(latestSeed) && latestSeed.length) client.telemetry.seed(latestSeed);
  }, [latestSeed, client]);

  const { data: history, isPending: historyPending } = useQuery({
    queryKey: queryKeys.hub.fleet.telemetrySeries(nodeId, windowMinutes),
    queryFn: () => {
      const since =
        windowMinutes > 15 ? Math.floor(Date.now() / 1000) - windowMinutes * 60 : 0;
      return client.call(
        "node.telemetry.series",
        since > 0 ? { node_id: nodeId, since } : { node_id: nodeId },
      );
    },
    enabled: Boolean(nodeId),
    staleTime: windowMinutes <= 15 ? 10_000 : windowMinutes <= 2880 ? 30_000 : 60_000,
  });

  const subscribeNode = useCallback((cb: () => void) => (nodeId ? client.telemetry.subscribeNode(nodeId, cb) : () => {}), [client, nodeId]);

  const liveSeries = useSyncExternalStore(
    subscribeNode,
    () => client.telemetry.series(nodeId),
    () => client.telemetry.series(nodeId),
  );

  const liveLatest = useSyncExternalStore(
    subscribeNode,
    () => client.telemetry.latest(nodeId),
    () => client.telemetry.latest(nodeId),
  );

  const resolution: TelemetryResolution =
    history?.resolution === "1m" || history?.resolution === "10m"
      ? history.resolution
      : windowMinutes <= 15
        ? "raw"
        : windowMinutes <= 2880
          ? "1m"
          : "10m";

  const series = useMemo<readonly TelemetrySeriesPoint[]>(() => {
    const base = history?.points ?? [];
    if (windowMinutes > 15 || resolution !== "raw") return base;
    if (base.length === 0) return liveSeries;
    const lastTs = base[base.length - 1]?.ts ?? 0;
    const newer = liveSeries.filter((p) => p.ts > lastTs);
    return newer.length > 0 ? [...base, ...newer] : base;
  }, [history?.points, liveSeries, windowMinutes, resolution]);

  const latestList = Array.isArray(latestSeed) ? latestSeed : [];
  const latest =
    liveLatest ?? latestList.find((s) => s.node_id === nodeId);

  return {
    latest,
    series,
    resolution,
    loading: Boolean(nodeId) && historyPending && series.length === 0,
  };
}

/**
 * 按需拉取单节点 Top N 进程（绝不后台轮询，仅在用户主动触发 fetchTop 时经 React Query 请求）。
 */
export function useNodeTopProcesses(nodeId: string): {
  data: NodeTelemetryTopResult | undefined;
  loading: boolean;
  denied: boolean;
  error: unknown;
  fetchTop: (limit?: number) => Promise<void>;
} {
  const client = useAppClient();
  const limitRef = useRef(10);

  const query = useQuery({
    queryKey: queryKeys.host.telemetry.top(nodeId),
    queryFn: () => client.call("node.telemetry.top", { node_id: nodeId, limit: limitRef.current }),
    enabled: false,
    retry: false,
  });

  const denied =
    query.error instanceof ControlError &&
    (query.error.code === "AIR-DENIED" || query.error.status === 401 || query.error.status === 403);

  const fetchTop = useCallback(
    async (limit = 10) => {
      if (!nodeId) return;
      limitRef.current = limit;
      await query.refetch();
    },
    [nodeId, query],
  );

  return {
    data: query.data,
    loading: query.isFetching,
    denied,
    error: denied ? null : query.error,
    fetchTop,
  };
}
