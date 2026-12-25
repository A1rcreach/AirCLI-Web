import { useCallback, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAvailability } from "../../access";
import { useAppClient, useDomainQuery, useHostQuery, useTelemetryCluster, queryKeys, queryMatchers } from "../../api";
import { useNow } from "../../primitive/time";
import { asNodeStatus, useFleetSource, type NodeStatus } from "../fleet/public";
import { phaseCounts, useServicesSource } from "../services/public";
import { expiryTier, useCertsSource } from "../certificates/public";
import { useInbox } from "../notifications/public";
import type { TelemetrySeriesPoint } from "../../contract/contract";
import { useDashboardPrefs } from "./layout-prefs";
import { useDiscoverySource } from "../discovery/public";
import { useAuditSource } from "../audit/public";

/**
 * 看板数据聚合：布局偏好 → 刷新节拍 → 各域查询（按权限启用）→ 节点范围 → 遥测序列合并 → KPI 汇总。
 * 只负责数据，不渲染任何视图。
 */
export function useDashboardData() {
  const queryClient = useQueryClient();
  const prefs = useDashboardPrefs();
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(() => Date.now());

  const nodesSource = useFleetSource();
  const servicesSource = useServicesSource();
  const certsSource = useCertsSource();
  const monitorSource = useDiscoverySource();
  const auditSource = useAuditSource();

  const refetchMs: number | false = prefs.refreshSec > 0 ? prefs.refreshSec * 1000 : false;

  const nodesAllowed = useAvailability("node.list").state === "available";
  const servicesAllowed = useAvailability("service.list").state === "available";
  const certsAllowed = useAvailability("cert.list").state === "available";
  const findingsAllowed = useAvailability("service.monitor.findings").state === "available";
  const auditAllowed = useAvailability("audit.authz.list").state === "available";
  const telemetryLatestAllowed = useAvailability("node.telemetry.latest").state !== "unavailable";
  const telemetrySeriesAvail = useAvailability("node.telemetry.series");
  const telemetrySeriesAllowed = telemetrySeriesAvail.state === "available";

  const nodesQuery = useDomainQuery(queryKeys.hub.dashboard.nodes, (signal) => nodesSource.list(signal), {
    enabled: nodesAllowed,
    refetchInterval: refetchMs,
  });
  const servicesQuery = useHostQuery((n) => queryKeys.host.dashboard.services(n), (signal) => servicesSource.list(signal), {
    enabled: servicesAllowed,
    refetchInterval: refetchMs,
  });
  const certsQuery = useDomainQuery(queryKeys.hub.dashboard.certs, (signal) => certsSource.list(signal), {
    enabled: certsAllowed,
    refetchInterval: refetchMs,
  });
  const findingsQuery = useDomainQuery(queryKeys.hub.dashboard.findings, (signal) => monitorSource.findings(true, signal), {
    enabled: findingsAllowed,
    refetchInterval: refetchMs,
  });
  const auditQuery = useDomainQuery(queryKeys.hub.dashboard.audit, (signal) => auditSource.authz({ limit: 12 }, null, signal), {
    enabled: auditAllowed,
    refetchInterval: refetchMs,
  });

  const latestTelemetry = useTelemetryCluster(telemetryLatestAllowed);
  const { state: inboxState } = useInbox();

  const nodeOptions = useMemo(() => {
    const byId = new Map<string, { id: string; name: string; status: NodeStatus }>();
    for (const n of nodesQuery.data ?? []) {
      byId.set(n.id, { id: n.id, name: n.name || n.id, status: asNodeStatus(n.status) });
    }
    for (const s of latestTelemetry) {
      if (!byId.has(s.node_id)) {
        byId.set(s.node_id, { id: s.node_id, name: s.node_id, status: "online" });
      }
    }
    return [...byId.values()];
  }, [nodesQuery.data, latestTelemetry]);

  const effectiveNodeId = useMemo(() => {
    if (prefs.selectedNodeId === "all") return "all";
    if (nodeOptions.length === 0) return "all";
    return nodeOptions.some((n) => n.id === prefs.selectedNodeId) ? prefs.selectedNodeId : "all";
  }, [prefs.selectedNodeId, nodeOptions]);

  const targetNodeIds = useMemo(() => {
    if (effectiveNodeId !== "all") return [effectiveNodeId];
    const ids = nodeOptions.map((n) => n.id);
    return ids.slice(0, 12);
  }, [effectiveNodeId, nodeOptions]);

  const client = useAppClient();
  const seriesQuery = useDomainQuery(
    queryKeys.hub.fleet.dashboardSeries(prefs.windowMinutes, targetNodeIds.join(",")),
    async (signal) => {
      const since =
        prefs.windowMinutes > 15 ? Math.floor(Date.now() / 1000) - prefs.windowMinutes * 60 : 0;
      const rows = await Promise.all(
        targetNodeIds.map(async (nodeId) => {
          const params = since > 0 ? { node_id: nodeId, since } : { node_id: nodeId };
          const res = await client.call("node.telemetry.series", params, { signal });
          return [nodeId, res.points] as const;
        }),
      );
      return rows;
    },
    { enabled: telemetrySeriesAllowed && targetNodeIds.length > 0, staleTime: 15_000, refetchInterval: refetchMs },
  );

  const seriesByNode = useMemo(() => {
    const map = new Map<string, readonly TelemetrySeriesPoint[]>();
    for (const [id, samples] of seriesQuery.data ?? []) {
      map.set(id, samples);
    }
    // 15m 窗口下如实时流有更新样本，补充到对应节点末尾
    if (prefs.windowMinutes <= 15) {
      for (const id of targetNodeIds) {
        const live = client.telemetry.series(id);
        if (live.length > 0) {
          const existing = map.get(id) ?? [];
          if (existing.length === 0) {
            map.set(id, live);
          } else {
            const lastTs = existing[existing.length - 1]?.ts ?? 0;
            const newer = live.filter((s) => s.ts > lastTs);
            if (newer.length > 0) map.set(id, [...existing, ...newer]);
          }
        }
      }
    }
    return map;
  }, [seriesQuery.data, prefs.windowMinutes, targetNodeIds, client]);

  const handleManualRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries({
        predicate: queryMatchers.dashboardRefresh,
      });
      setLastUpdated(Date.now());
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  const hiddenSet = useMemo(() => new Set(prefs.hiddenPanels), [prefs.hiddenPanels]);
  const visiblePanels = useMemo(
    () => prefs.panelOrder.filter((id) => !hiddenSet.has(id)),
    [prefs.panelOrder, hiddenSet],
  );


  const nowSec = useNow();

  // KPI 汇总数据
  const kpi = useMemo(() => {
    const allNodes = nodesQuery.data ?? [];
    const onlineNodes = allNodes.filter((n) => asNodeStatus(n.status) === "online").length;
    const relevantSamples =
      effectiveNodeId === "all"
        ? latestTelemetry
        : latestTelemetry.filter((s) => s.node_id === effectiveNodeId);
    const cpuSamples = relevantSamples.filter((s) => s.cpu_percent !== undefined);
    const avgCpu =
      cpuSamples.length > 0
        ? cpuSamples.reduce((acc, s) => acc + (s.cpu_percent ?? 0), 0) / cpuSamples.length
        : null;

    const allServices = servicesQuery.data ?? [];
    const svcCounts = phaseCounts(allServices);
    const runningServices = svcCounts.get("running") ?? 0;
    const attentionServices = allServices.filter((s) => s.phase === "failed" || s.phase === "degraded").length;

    const allCerts = certsQuery.data ?? [];
    let validCerts = 0;
    let expiringCerts = 0;
    for (const c of allCerts) {
      const tier = expiryTier(c.notAfter, nowSec);
      if (tier !== "expired") validCerts += 1;
      if (tier === "expired" || tier === "d7" || tier === "d14" || tier === "d30") expiringCerts += 1;
    }

    const openFindings = findingsQuery.data?.length ?? 0;
    const unreadNotifs = inboxState.unread;

    return {
      totalNodes: allNodes.length,
      onlineNodes,
      avgCpu,
      totalServices: allServices.length,
      runningServices,
      attentionServices,
      totalCerts: allCerts.length,
      validCerts,
      expiringCerts,
      openFindings,
      unreadNotifs,
      activeAlerts: openFindings + unreadNotifs,
    };
  }, [nodesQuery.data, latestTelemetry, effectiveNodeId, servicesQuery.data, certsQuery.data, nowSec, findingsQuery.data, inboxState.unread]);


  return {
    prefs,
    refreshing,
    lastUpdated,
    handleManualRefresh,
    nodesQuery,
    servicesQuery,
    certsQuery,
    findingsQuery,
    auditQuery,
    latestTelemetry,
    seriesQuery,
    seriesByNode,
    nodeOptions,
    effectiveNodeId,
    hiddenSet,
    visiblePanels,
    nodesAllowed,
    servicesAllowed,
    certsAllowed,
    findingsAllowed,
    auditAllowed,
    telemetrySeriesAvail,
    telemetrySeriesAllowed,
    nowSec,
    kpi,
  };
}

export type DashboardData = ReturnType<typeof useDashboardData>;
