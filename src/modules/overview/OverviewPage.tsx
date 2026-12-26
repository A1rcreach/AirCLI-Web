import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, RotateCcw, Server } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { useAccessState } from "../../access";
import { queryKeys, useDomainQuery, useTelemetryCluster } from "../../api";
import { useInbox } from "../notifications/public";
import { PageScaffold } from "../../layout/PageScaffold";
import { AppLink, useNavigation } from "../../navigation";
import { LOCAL_HOST_ID } from "../../primitive/local-host";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { useFavoriteHosts } from "../../node-scope/host-favorites";
import { BrandLoader } from "../../brand";
import { HostGridSkeleton, TableSkeleton } from "../../components/base/Skeleton";
import { useStaggerEntrance } from "../../runtime/motion";
import { EmptyState } from "../../components/composite/EmptyState";
import { expiryTier, useCertsSource } from "../certificates/public";
import { LIST_POLL_MS, phaseCounts, useServicesSource } from "../services/public";
import { STATUS_POLL_MS, useGatewaySource } from "../sites/public";
import { OverviewBentoHero } from "./OverviewBentoHero";
import { HostWallToolbar } from "./HostWallToolbar";
import { HostCard, type HubControlContext } from "./HostCard";
import { HostListView } from "./HostListView";
import { AttentionStrip, type AttentionAction } from "./AttentionStrip";
import {
  buildHostWallItems,
  resolveOverviewHostDirectory,
  filterHostWall,
  type HostFilter,
} from "./model";
import { setOverviewHostView, useOverviewHostView } from "./prefs";
import type { OverviewSearch } from "./search";
import { useFleetSource } from "../fleet/public";
import { useDiscoverySource } from "../discovery/public";

/**
 * 旗舰全局主机态势墙（/overview）：
 * - 顶部 Bento 首屏：左侧 2×3 高质感 KPI 磁贴 + 右侧轻量内联 SVG 世界主机拓扑小地图（支持地区联动筛选与直达主机）；
 * - 主视口：全部主机实时态势墙（Sentinel 级精致卡片网格 / 高密度列表双视图，偏好持久化）；
 * - 底部：按需折叠的「待处理事项」带（无异常时不渲染占位）；
 * - 1 → N 平滑演进：cluster 模式仅 1 台主机且未携带 ?view=all 时直达该主机单机工作区，返回时带 ?view=all 防死循环。
 */
export function OverviewPage({ search }: { search?: OverviewSearch }) {
  const { t, format, locale } = useI18n();
  const { snapshot } = useAccessState();
  const nodesSource = useFleetSource();
  const servicesSource = useServicesSource();
  const certsSource = useCertsSource();
  const gatewaySource = useGatewaySource();
  const monitorSource = useDiscoverySource();
  const { navigate } = useNavigation();
  const now = useNow();
  const favorites = useFavoriteHosts();
  const view = useOverviewHostView();
  const { state: notifState } = useInbox();

  const [filter, setFilter] = useState<HostFilter>("all");
  const [query, setQuery] = useState("");
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);
  const redirectedRef = useRef(false);
  const attentionRef = useRef<HTMLDivElement>(null);
  const hostGridRef = useRef<HTMLDivElement>(null);

  const can = (op: string) => Boolean(snapshot?.ops.get(op)?.allow);
  const canNodes = can("node.list");
  const canServices = can("service.list");
  const canCerts = can("cert.list");
  const canGateway = can("gateway.status");
  const canSites = can("gateway.site.list");
  const canMonitor = can("service.monitor.findings");

  const nodesQuery = useDomainQuery(
    queryKeys.hub.fleet.list,
    (signal) => nodesSource.list(signal),
    { enabled: canNodes },
  );
  const hubQuery = useDomainQuery(
    queryKeys.hub.fleet.hubStatus,
    (signal) => nodesSource.hubStatus(signal),
    { enabled: canNodes },
  );
  const telemetry = useTelemetryCluster(canNodes);

  const servicesQuery = useDomainQuery(
    queryKeys.host.services.list(null),
    (signal) => servicesSource.list(signal),
    { enabled: canServices, refetchInterval: LIST_POLL_MS },
  );
  const certsQuery = useDomainQuery(
    queryKeys.host.certs.list(null),
    (signal) => certsSource.list(signal),
    { enabled: canCerts },
  );
  const gatewayQuery = useDomainQuery(
    queryKeys.host.sites.status(null),
    (signal) => gatewaySource.status(signal),
    { enabled: canGateway, refetchInterval: STATUS_POLL_MS },
  );
  const sitesQuery = useDomainQuery(
    queryKeys.host.sites.list(null),
    (signal) => gatewaySource.sites(signal),
    { enabled: canSites },
  );
  const findingsQuery = useDomainQuery(
    queryKeys.host.discovery.findings(null, true),
    (signal) => monitorSource.findings(true, signal),
    { enabled: canMonitor },
  );

  const rawNodes = nodesQuery.data;
  const hubMode = hubQuery.data?.mode;
  const hubNodeId = hubQuery.data?.nodeId;

  // 统一托管主机目录：全模式直接消费后端 node.list 唯一真相源
  const directory = useMemo(
    () =>
      resolveOverviewHostDirectory({
        nodes: rawNodes ?? [],
        hubMode,
        hubNodeId,
        localHostId: LOCAL_HOST_ID,
      }),
    [hubMode, hubNodeId, rawNodes],
  );

  // 1 → N 平滑演进：集群仅 1 台主机且未带 ?view=all 时直达该主机单机工作区；
  // 单机模式首页始终展示本机主机卡片与地图，不做自动跳转
  const shouldAutoEnterSingleHost =
    canNodes &&
    directory.kind === "cluster" &&
    directory.entries.length === 1 &&
    hubMode !== undefined &&
    search?.view !== "all";

  useEffect(() => {
    if (!shouldAutoEnterSingleHost || redirectedRef.current) return;
    const only = directory.entries[0];
    if (!only) return;
    redirectedRef.current = true;
    void navigate({ to: "/hosts/$hostId", params: { hostId: only.id }, replace: true });
  }, [directory, navigate, shouldAutoEnterSingleHost]);

  const serviceSummary = useMemo(() => {
    const list = servicesQuery.data ?? [];
    const counts = phaseCounts(list);
    const failed = (counts.get("failed") ?? 0) + (counts.get("degraded") ?? 0);
    return {
      list,
      total: list.length,
      running: counts.get("running") ?? 0,
      failed,
    };
  }, [servicesQuery.data]);

  const certSummary = useMemo(() => {
    const list = certsQuery.data ?? [];
    let expired = 0;
    let expiring = 0;
    const attentionCerts: { name: string; notAfter: number; expired: boolean }[] = [];
    for (const c of list) {
      const tier = expiryTier(c.notAfter, now);
      if (tier === "expired") {
        expired += 1;
        attentionCerts.push({ name: c.name, notAfter: c.notAfter, expired: true });
      } else if (tier === "d7" || tier === "d14" || tier === "d30") {
        expiring += 1;
        attentionCerts.push({ name: c.name, notAfter: c.notAfter, expired: false });
      }
    }
    attentionCerts.sort((a, b) => a.notAfter - b.notAfter);
    return { total: list.length, expired, expiring, attentionCerts };
  }, [certsQuery.data, now]);

  const targetHostId = useMemo(() => {
    const local = directory.entries.find((e) => e.local);
    return local ? local.id : LOCAL_HOST_ID;
  }, [directory]);

  const wallItems = useMemo(
    () =>
      buildHostWallItems({
        directory,
        telemetry,
        favorites,
        hubFailedServices: serviceSummary.failed,
      }),
    [directory, favorites, serviceSummary.failed, telemetry],
  );

  const onlineHosts = useMemo(() => wallItems.filter((i) => i.online).length, [wallItems]);

  const { totalRxBps, totalTxBps, totalTrafficBytes } = useMemo(() => {
    let rx = 0;
    let tx = 0;
    let total = 0;
    for (const item of wallItems) {
      if (!item.online || !item.telemetry) continue;
      rx += item.telemetry.net_rx_bps ?? 0;
      tx += item.telemetry.net_tx_bps ?? 0;
      total += (item.telemetry.net_rx_total_bytes ?? 0) + (item.telemetry.net_tx_total_bytes ?? 0);
    }
    return { totalRxBps: rx, totalTxBps: tx, totalTrafficBytes: total };
  }, [wallItems]);

  const counts = useMemo(
    () => ({
      all: wallItems.length,
      attention: wallItems.filter((i) => i.needsAttention || i.isHighLoad).length,
      online: onlineHosts,
      offline: wallItems.length - onlineHosts,
      highLoad: wallItems.filter((i) => i.isHighLoad).length,
      favorite: wallItems.filter((i) => i.isFavorite).length,
    }),
    [onlineHosts, wallItems],
  );

  const selectedRegionBadge = useMemo(() => {
    if (!selectedRegion) return null;
    const match = wallItems.find((i) => i.meta.region?.key === selectedRegion)?.meta.region;
    if (!match) return { label: selectedRegion };
    return {
      code: match.code,
      label: locale === "en" ? match.nameEn : match.nameZh,
    };
  }, [locale, selectedRegion, wallItems]);

  const visibleItems = useMemo(
    () => filterHostWall(wallItems, filter, query, selectedRegion),
    [filter, query, selectedRegion, wallItems],
  );
  useStaggerEntrance(
    hostGridRef,
    {
      selector: "[data-host-card]",
      y: 12,
      stagger: 0.045,
      disabled: view !== "grid" || visibleItems.length === 0,
    },
    [view, filter, selectedRegion, visibleItems.length],
  );

  const hubContext: HubControlContext | undefined = useMemo(() => {
    if (!canServices && !canSites && !canGateway) return undefined;
    const sitesTotal = sitesQuery.data?.length ?? gatewayQuery.data?.sites ?? 0;
    return {
      servicesRunning: serviceSummary.running,
      servicesTotal: serviceSummary.total,
      servicesFailed: serviceSummary.failed,
      sitesTotal,
    };
  }, [canGateway, canServices, canSites, gatewayQuery.data?.sites, serviceSummary, sitesQuery.data?.length]);

  const warningFindings = useMemo(
    () => (findingsQuery.data ?? []).filter((f) => f.severity === "warning"),
    [findingsQuery.data],
  );
  const alertCount = (findingsQuery.data?.length ?? 0) + notifState.unread;

  const attentionActions = useMemo<AttentionAction[]>(() => {
    const actions: AttentionAction[] = [];

    for (const host of wallItems) {
      if (!host.online) {
        actions.push({
          id: `host-off:${host.id}`,
          kind: "host",
          severity: "danger",
          title: t("overview.attention.hostOffline", { name: host.name }),
          detail: host.address || host.id,
          to: "/hosts/$hostId",
          params: { hostId: host.id },
        });
      } else if (host.node.inventoryStale || host.node.hostCapabilitiesStale) {
        actions.push({
          id: `host-stale:${host.id}`,
          kind: "host",
          severity: "warning",
          title: t("overview.attention.hostStale", { name: host.name }),
          detail: t("nodes.inventory.stale"),
          to: "/hosts/$hostId",
          params: { hostId: host.id },
        });
      }
    }

    for (const svc of serviceSummary.list) {
      if (svc.phase === "failed" || svc.phase === "degraded") {
        actions.push({
          id: `svc:${svc.name}`,
          kind: "service",
          severity: svc.phase === "failed" ? "danger" : "warning",
          title: t("overview.attention.serviceIssue", { name: svc.name }),
          detail: svc.phase,
          to: "/hosts/$hostId/services/$name",
          params: { hostId: targetHostId, name: svc.name },
        });
      }
    }

    for (const cert of certSummary.attentionCerts) {
      actions.push({
        id: `cert:${cert.name}`,
        kind: "cert",
        severity: cert.expired ? "danger" : "warning",
        title: cert.expired
          ? t("overview.attention.certExpired", { name: cert.name })
          : t("overview.attention.certExpiring", { name: cert.name }),
        detail: format.relative(unixSeconds(cert.notAfter), now),
        to: "/hosts/$hostId/certificates",
        params: { hostId: targetHostId },
        search: { expiring: 30 },
      });
    }

    for (const finding of warningFindings) {
      actions.push({
        id: `finding:${finding.id}`,
        kind: "alert",
        severity: "warning",
        title: finding.subject,
        detail: finding.detail,
        to: "/hosts/$hostId/services",
        params: { hostId: targetHostId },
      });
    }

    return actions;
  }, [certSummary.attentionCerts, format, now, serviceSummary.list, t, targetHostId, wallItems, warningFindings]);

  const title = t("module.overview");
  const isLoadingWall =
    canNodes &&
    nodesQuery.status === "pending" &&
    nodesQuery.data === undefined;

  if (shouldAutoEnterSingleHost) {
    return (
      <PageScaffold hideHeader regionLabel={title}>
        <div className="flex min-h-56 items-center justify-center">
          <BrandLoader context="route-unknown" size="compact" delayMs={150} label={t("common.loading")} />
        </div>
      </PageScaffold>
    );
  }

  const handleFocusAlerts = () => {
    if (attentionRef.current) {
      attentionRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else {
      void navigate({ to: "/dashboard" });
    }
  };

  return (
    <PageScaffold hideHeader regionLabel={title}>
      <div className="flex flex-col gap-4">
        {/* 顶部 Bento 首屏：2×3 KPI 磁贴 + 世界主机拓扑小地图 */}
        <OverviewBentoHero
          items={wallItems}
          onlineHosts={onlineHosts}
          totalHosts={wallItems.length}
          servicesRunning={serviceSummary.running}
          servicesTotal={serviceSummary.total}
          servicesFailed={serviceSummary.failed}
          certsTotal={certSummary.total}
          certsExpiring={certSummary.expiring}
          certsExpired={certSummary.expired}
          alertCount={alertCount}
          totalRxBps={totalRxBps}
          totalTxBps={totalTxBps}
          totalTrafficBytes={totalTrafficBytes}
          selectedRegion={selectedRegion}
          onSelectRegion={setSelectedRegion}
          onSelectHost={(hostId) => void navigate({ to: "/hosts/$hostId", params: { hostId } })}
          onFocusOnline={() => setFilter((prev) => (prev === "online" ? "all" : "online"))}
          onFocusAlerts={handleFocusAlerts}
          onOpenServices={() =>
            void navigate({ to: "/hosts/$hostId/services", params: { hostId: targetHostId } })
          }
          onOpenCerts={() =>
            void navigate({ to: "/hosts/$hostId/certificates", params: { hostId: targetHostId } })
          }
        />

        {/* 主视口：全局主机态势墙 */}
        <section aria-label={t("overview.wall.aria")} className="flex flex-col gap-4">
          <HostWallToolbar
            filter={filter}
            onFilterChange={setFilter}
            query={query}
            onQueryChange={setQuery}
            view={view}
            onViewChange={setOverviewHostView}
            counts={counts}
            selectedRegion={selectedRegionBadge}
            onClearRegion={() => setSelectedRegion(null)}
          />

          {isLoadingWall ? (
            view === "list" ? (
              <TableSkeleton rows={6} columns={5} label={t("common.loading")} />
            ) : (
              <HostGridSkeleton count={6} label={t("common.loading")} />
            )
          ) : wallItems.length === 0 ? (
            <EmptyState
              icon={<Server className="size-6" />}
              title={t("overview.wall.emptyTitle")}
              description={t("overview.wall.emptyDesc")}
              actions={
                <AppLink
                  to="/governance/enroll"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-medium text-fg-on-accent transition-opacity hover:opacity-90"
                >
                  <Plus aria-hidden className="size-3.5" />
                  <span>{t("overview.wall.enrollCta")}</span>
                </AppLink>
              }
            />
          ) : visibleItems.length === 0 ? (
            <EmptyState
              icon={<Server className="size-6" />}
              title={t("overview.wall.noMatchTitle")}
              description={t("overview.wall.noMatchDesc")}
              actions={
                <button
                  type="button"
                  onClick={() => {
                    setFilter("all");
                    setQuery("");
                    setSelectedRegion(null);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-default bg-(--card-bg) px-3 text-xs font-medium text-fg transition-colors hover:border-line-strong"
                >
                  <RotateCcw aria-hidden strokeWidth={1.75} className="size-3.5 text-fg-tertiary" />
                  <span>{t("overview.wall.resetFilter")}</span>
                </button>
              }
            />
          ) : view === "list" ? (
            <HostListView items={visibleItems} hubContext={hubContext} />
          ) : (
            <div
              ref={hostGridRef}
              data-host-grid=""
              className="grid grid-cols-1 gap-4 narrow:[grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]"
            >
              {visibleItems.map((item) => (
                <HostCard
                  key={item.id}
                  item={item}
                />
              ))}
            </div>
          )}
        </section>

        {/* 底部按需折叠的「待处理事项」带（无异常时不渲染） */}
        <div ref={attentionRef}>
          <AttentionStrip items={attentionActions} />
        </div>
      </div>
    </PageScaffold>
  );
}
