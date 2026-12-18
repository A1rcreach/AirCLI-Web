import { useEffect, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type { NodeTelemetrySample } from "../contract/contract";
import { useAppClient } from "./client-context";
import { queryKeys } from "./keys";

/**
 * 订阅全集群最新实时遥测（先用 node.telemetry.latest 播种，再由 SSE 流 2s 推送更新）。
 */
export function useTelemetryCluster(enabled = true): readonly NodeTelemetrySample[] {
  const client = useAppClient();
  const { data: initial } = useQuery({
    queryKey: [...queryKeys.nodes, "telemetry-latest"],
    queryFn: () => client.call("node.telemetry.latest"),
    enabled,
    staleTime: 10_000,
  });

  useEffect(() => {
    if (initial?.length) client.telemetry.seed(initial);
  }, [initial, client]);

  return useSyncExternalStore(
    (cb) => (enabled ? client.telemetry.subscribeAll(cb) : () => {}),
    () => client.telemetry.latestAll(),
    () => client.telemetry.latestAll(),
  );
}

/**
 * 订阅单台节点的实时遥测序列（支持 15 分钟环形缓存或指定历史窗口 1m rollup）。
 */
export function useNodeTelemetry(nodeId: string, windowMinutes = 15): {
  latest: NodeTelemetrySample | undefined;
  series: readonly NodeTelemetrySample[];
  loading: boolean;
} {
  const client = useAppClient();
  const { data: historical, isLoading } = useQuery({
    queryKey: [...queryKeys.nodeDetail(nodeId), "telemetry-series", windowMinutes],
    queryFn: () => {
      const since = windowMinutes > 15 ? Math.floor(Date.now() / 1000) - windowMinutes * 60 : 0;
      return client.call("node.telemetry.series", since > 0 ? { node_id: nodeId, since } : { node_id: nodeId });
    },
    enabled: Boolean(nodeId),
    staleTime: 15_000,
  });

  useEffect(() => {
    if (historical?.length && windowMinutes <= 15) {
      client.telemetry.seed(historical);
    }
  }, [historical, windowMinutes, client]);

  const liveSeries = useSyncExternalStore(
    (cb) => (nodeId ? client.telemetry.subscribeNode(nodeId, cb) : () => {}),
    () => client.telemetry.series(nodeId),
    () => client.telemetry.series(nodeId),
  );

  const series = windowMinutes > 15 ? (historical ?? liveSeries) : liveSeries;
  const latest = liveSeries[liveSeries.length - 1] ?? series[series.length - 1];

  return { latest, series, loading: isLoading && series.length === 0 };
}
