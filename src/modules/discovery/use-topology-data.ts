import { useCallback, useMemo } from "react";
import { useAvailability } from "../../access";
import { queryKeys, useDomainQuery, useHostQuery } from "../../api";
import { buildTopologyGraph, type TopologyGraph } from "../../domain-ui/topology";
import { toUnixMillis } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { useCurrentHostId } from "../../navigation";
import { useCertsSource } from "../certificates/public";
import { useFleetSource } from "../fleet/public";
import { useServicesSource } from "../services/public";
import { useGatewaySource } from "../sites/public";

export interface UseTopologyDataResult {
  graph: TopologyGraph;
  loading: boolean;
  hasAnySource: boolean;
  reload: () => void;
}

/**
 * 空间拓扑统一数据聚合（网关 → 证书 → 服务 → 节点）：
 * 全部走各领域模块 public.ts 暴露的数据源与权限门禁，共享全站 TanStack Query 缓存。
 */
export function useTopologyData(options?: { enabled?: boolean; hostNodeId?: string }): UseTopologyDataResult {
  const enabled = options?.enabled ?? true;
  const routeHostId = useCurrentHostId();
  const hostId = options?.hostNodeId ?? routeHostId;
  const nowMs = toUnixMillis(useNow());

  const gatewaySource = useGatewaySource();
  const certsSource = useCertsSource();
  const servicesSource = useServicesSource();
  const fleetSource = useFleetSource();

  const sitesAllowed = useAvailability("gateway.site.list").state === "available";
  const statusAllowed = useAvailability("gateway.status").state === "available";
  const certsAllowed = useAvailability("cert.list").state === "available";
  const servicesAllowed = useAvailability("service.list").state === "available";
  const nodesAllowed = useAvailability("node.list").state === "available";

  const hasAnySource = sitesAllowed || certsAllowed || servicesAllowed || nodesAllowed;

  const sitesQuery = useHostQuery(
    (n) => queryKeys.host.sites.list(n),
    (signal) => gatewaySource.sites(signal),
    { enabled: enabled && sitesAllowed },
  );
  const statusQuery = useHostQuery(
    (n) => queryKeys.host.sites.status(n),
    (signal) => gatewaySource.status(signal),
    { enabled: enabled && statusAllowed },
  );
  const certsQuery = useHostQuery(
    (n) => queryKeys.host.certs.list(n),
    (signal) => certsSource.list(signal),
    { enabled: enabled && certsAllowed },
  );
  const servicesQuery = useHostQuery(
    (n) => queryKeys.host.services.list(n),
    (signal) => servicesSource.list(signal),
    { enabled: enabled && servicesAllowed },
  );
  const nodesQuery = useDomainQuery(
    queryKeys.hub.fleet.list,
    (signal) => fleetSource.list(signal),
    { enabled: enabled && nodesAllowed },
  );

  const graph = useMemo(
    () =>
      buildTopologyGraph({
        sites: sitesQuery.data,
        gatewayStatus: statusQuery.data,
        certs: certsQuery.data,
        services: servicesQuery.data,
        nodes: nodesQuery.data,
        currentHostId: hostId,
        nowMs,
      }),
    [certsQuery.data, hostId, nodesQuery.data, nowMs, servicesQuery.data, sitesQuery.data, statusQuery.data],
  );

  const loading =
    (sitesAllowed && sitesQuery.status === "pending") ||
    (certsAllowed && certsQuery.status === "pending") ||
    (servicesAllowed && servicesQuery.status === "pending") ||
    (nodesAllowed && nodesQuery.status === "pending");

  const reload = useCallback(() => {
    if (sitesAllowed) sitesQuery.reload();
    if (statusAllowed) statusQuery.reload();
    if (certsAllowed) certsQuery.reload();
    if (servicesAllowed) servicesQuery.reload();
    if (nodesAllowed) nodesQuery.reload();
  }, [certsAllowed, certsQuery, nodesAllowed, nodesQuery, servicesAllowed, servicesQuery, sitesAllowed, sitesQuery, statusAllowed, statusQuery]);

  return { graph, loading, hasAnySource, reload };
}
