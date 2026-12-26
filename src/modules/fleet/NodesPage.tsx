import { EmptyState } from "../../components/composite/EmptyState";
import { buttonClassName } from "../../components/base/button-styles";
import { RefreshCw, Network } from "lucide-react";
import * as m from "motion/react-m";
import { useI18n } from "../../i18n/i18n-context";
import { formatByteRate, formatGiB } from "../../primitive/bytes";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { AppLink, useNavigation } from "../../navigation";
import { useAppClient, useDomainQuery, queryKeys, useTelemetryCluster } from "../../api";
import { useSources } from "../../ports";
import { useAvailability } from "../../access";
import { SpotlightCard } from "../../runtime/motion";
import { SPRING_SNAPPY } from "../../runtime/motion";
import { resolveHostMeta } from "../../node-scope/host-meta";
import { MetricFlow, HairlineMeter, KpiTile, MetricIcon } from "../../components/visual";
import { CapabilityBadges, OsBadge, RegionBadge } from "../../domain-ui/visual";
import { TrafficBarChart } from "../../domain-ui/charts";
import { FleetScaffold } from "./FleetScaffold";
import { HubPanel } from "./HubPanel";
import { NodeStatusBadge } from "./labels";
import { asNodeStatus, staleHint } from "./model";
import type { NodeRecord } from "./source";

/** /nodes：节点名录置顶首屏 + 紧凑 Hub 态势条 + 下方遥测与月度流量。 */
export function NodesPage() {
  const { t, format, locale } = useI18n();
  const source = useSources().fleet;
  const client = useAppClient();
  const now = useNow();
  const { navigate } = useNavigation();
  const canListTokens = useAvailability("node.token.list").state === "available";
  const canReadHub = useAvailability("node.hub.status").state === "available";
  const hub = useDomainQuery(queryKeys.hub.fleet.hubStatus, (signal) => source.hubStatus(signal));
  const nodes = useDomainQuery(queryKeys.hub.fleet.list, (signal) => source.list(signal));
  const telemetry = useTelemetryCluster(true);
  const { data: traffic = [] } = useDomainQuery(queryKeys.hub.fleet.telemetryTraffic(), (signal) => client.call("node.telemetry.traffic", {}, { signal }), { staleTime: 60_000 });

  const reload = () => {
    hub.reload();
    nodes.reload();
  };

  const list = nodes.data ?? [];
  const count = (pred: (n: NodeRecord) => boolean) => list.filter(pred).length;
  const onlineCount = count((n) => asNodeStatus(n.status) === "online");
  const offlineCount = count((n) => asNodeStatus(n.status) === "offline");
  const otherCount = count((n) => {
    const s = asNodeStatus(n.status);
    return s === "joining" || s === "revoked";
  });

  const columns: Column<NodeRecord>[] = [
    {
      key: "name",
      header: t("nodes.col.name"),
      cell: (n) => {
        const meta = resolveHostMeta({ id: n.id, name: n.name, hostCapabilities: n.hostCapabilities });
        return (
          <span className="flex flex-col gap-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <AppLink to="/hosts/$hostId" params={{ hostId: n.id }} className="font-medium text-accent-fg hover:underline">
                {n.name || n.id}
              </AppLink>
              {meta.region ? <RegionBadge region={meta.region} locale={locale === "en" ? "en" : "zh"} /> : null}
              <OsBadge os={meta.os} />
            </span>
            <span className="font-mono text-2xs text-fg-tertiary">{n.id}</span>
          </span>
        );
      },
    },
    {
      key: "status",
      header: t("nodes.col.status"),
      cell: (n) => (
        <span className="flex flex-wrap items-center gap-2">
          <NodeStatusBadge status={n.status} />
          {staleHint(n.status, n.inventoryStale, n.hostCapabilitiesStale) ? <Badge tone="warning">{t("nodes.inventory.stale")}</Badge> : null}
        </span>
      ),
    },
    {
      key: "seen",
      header: t("nodes.col.lastSeen"),
      cell: (n) => (n.lastSeen ? (format.prefs.relative ? format.relative(unixSeconds(n.lastSeen), now) : format.dateTime(unixSeconds(n.lastSeen))) : "—"),
      className: "text-fg-secondary",
    },
    {
      key: "gen",
      header: t("nodes.col.generation"),
      cell: (n) => (
        <span className="font-mono text-xs">
          {n.appliedGeneration}
          {n.pendingGeneration > n.appliedGeneration ? <span className="text-state-warning"> → {n.pendingGeneration}</span> : null}
        </span>
      ),
    },
    {
      key: "caps",
      header: t("nodes.col.capabilities"),
      cell: (n) => {
        if (!n.hostCapabilities.length) return <span className="text-fg-tertiary">—</span>;
        const meta = resolveHostMeta({ id: n.id, name: n.name, hostCapabilities: n.hostCapabilities });
        return <CapabilityBadges capabilities={meta.capabilities} max={4} />;
      },
    },
  ];

  return (
    <FleetScaffold
      section="directory"
      actions={
        <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={reload}>
          {t("common.refresh")}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {nodes.data ? (
          <m.section
            aria-label={t("nodes.fleet.title")}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SNAPPY}
            className="grid grid-cols-2 gap-2.5 narrow:grid-cols-4"
          >
            <KpiTile label={t("nodes.fleet.stat.total")} value={list.length} icon="hosts" iconTinted />
            <KpiTile
              label={t("nodes.fleet.stat.online")}
              value={onlineCount}
              tone={onlineCount > 0 ? "success" : "default"}
              icon="uptime"
              iconTinted
              meter={list.length > 0 ? { value: (onlineCount / list.length) * 100, tone: "success" } : undefined}
            />
            <KpiTile
              label={t("nodes.fleet.stat.offline")}
              value={offlineCount}
              tone={offlineCount > 0 ? "danger" : "default"}
              icon="alerts"
              iconTinted
              meter={offlineCount > 0 && list.length > 0 ? { value: (offlineCount / list.length) * 100, tone: "danger" } : undefined}
            />
            <KpiTile
              label={t("nodes.fleet.stat.other")}
              value={otherCount}
              tone={otherCount > 0 ? "info" : "default"}
              icon="hub"
              iconTinted
            />
          </m.section>
        ) : null}
        <ResourceView resource={hub}>{(s) => <HubPanel status={s} />}</ResourceView>

        <ResourceView resource={nodes}>
          {(fleet) => (
            <div className="flex flex-col gap-5">
              <section className="flex flex-col gap-2.5">
                <div className="flex items-baseline justify-end gap-3">
                  <span className="font-mono text-xs text-fg-tertiary">{t("nodes.fleet.count", { n: fleet.length })}</span>
                </div>
                {fleet.length === 0 ? (
                  <EmptyState
                    icon={<Network className="size-5" />}
                    title={t("nodes.fleet.empty")}
                    description={t("nodes.fleet.emptyHint")}
                    actions={
                      canListTokens || canReadHub ? (
                        <>
                          {canListTokens ? (
                            <AppLink to="/governance/enroll/tokens" className={buttonClassName("secondary", "md")}>
                              {t("nav.gov.enrollTokens")}
                            </AppLink>
                          ) : null}
                          {canReadHub ? (
                            <AppLink to="/governance/enroll/setup" className={buttonClassName("primary", "md")}>
                              {t("nav.gov.enrollSetup")}
                            </AppLink>
                          ) : null}
                        </>
                      ) : undefined
                    }
                  />
                ) : (
                  <DataTable
                    label={t("nodes.fleet.title")}
                    columns={columns}
                    rows={[...fleet].sort((a, b) => {
                      const rank = (s: string) => (asNodeStatus(s) === "online" ? 0 : asNodeStatus(s) === "joining" ? 1 : asNodeStatus(s) === "offline" ? 2 : 3);
                      return rank(a.status) - rank(b.status) || a.name.localeCompare(b.name);
                    })}
                    rowKey={(n) => n.id}
                    onSelect={(n) => void navigate({ to: "/hosts/$hostId", params: { hostId: n.id } })}
                    empty={t("nodes.fleet.empty")}
                  />
                )}
              </section>

              {telemetry.length > 0 || traffic.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 wide:grid-cols-12">
                  {telemetry.length > 0 ? (
                    <section className={traffic.length > 0 ? "flex flex-col gap-2.5 wide:col-span-7" : "flex flex-col gap-2.5 wide:col-span-12"}>
                      <div className="flex items-center gap-2">
                        <MetricIcon kind="cpu" tinted size="sm" />
                        <h2 className="type-title text-fg">{t("nodes.telemetry.liveTitle")}</h2>
                      </div>
                      <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2">
                        {telemetry.map((sample) => {
                          const memPct = sample.mem_used_bytes !== undefined && sample.mem_total_bytes !== undefined && sample.mem_total_bytes > 0 ? (sample.mem_used_bytes / sample.mem_total_bytes) * 100 : 0;
                          const diskPct = sample.disk_used_bytes !== undefined && sample.disk_total_bytes !== undefined && sample.disk_total_bytes > 0 ? (sample.disk_used_bytes / sample.disk_total_bytes) * 100 : 0;
                          const nodeInfo = fleet.find((n) => n.id === sample.node_id);
                          const meta = resolveHostMeta({
                            id: sample.node_id,
                            name: nodeInfo?.name,
                            labels: nodeInfo?.labels,
                            region: nodeInfo?.labels.region,
                            country: nodeInfo?.labels.country,
                            os: nodeInfo?.labels.os,
                            arch: nodeInfo?.labels.arch,
                            hostCapabilities: nodeInfo?.hostCapabilities,
                            role: nodeInfo?.labels.role,
                          });
                          return (
                            <SpotlightCard
                              key={sample.node_id}
                              glow="accent"
                              className="hairline-top cursor-pointer p-3.5 transition-transform duration-150 hover:-translate-y-0.5"
                              onClick={() => void navigate({ to: "/hosts/$hostId", params: { hostId: sample.node_id } })}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="truncate text-sm font-semibold text-fg">{nodeInfo?.name || sample.node_id}</p>
                                    {meta.region ? <RegionBadge region={meta.region} locale={locale === "en" ? "en" : "zh"} /> : null}
                                  </div>
                                  <p className="mt-0.5 font-mono text-2xs text-fg-tertiary">{sample.node_id}</p>
                                </div>
                                <Badge tone={(sample.cpu_percent ?? 0) >= 90 || memPct >= 90 ? "warning" : "success"}>
                                  {t("nodes.telemetry.load", { load: sample.load1 !== undefined ? sample.load1.toFixed(2) : "—" })}
                                </Badge>
                              </div>
                              <div className="mt-3 grid grid-cols-2 gap-x-3.5 gap-y-2.5 text-xs">
                                <div className="flex flex-col gap-0.5">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="inline-flex items-center gap-1 text-2xs text-fg-tertiary">
                                      <MetricIcon kind="cpu" size="xs" />
                                      CPU
                                    </span>
                                    <span className="font-mono text-xs font-semibold tabular-nums text-fg">
                                      <MetricFlow value={sample.cpu_percent} decimals={1} suffix="%" />
                                    </span>
                                  </div>
                                  <HairlineMeter value={sample.cpu_percent ?? 0} tone={(sample.cpu_percent ?? 0) >= 90 ? "danger" : (sample.cpu_percent ?? 0) >= 75 ? "warning" : "cpu"} size="xs" label="CPU" />
                                </div>
                                <div className="flex flex-col gap-0.5">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="inline-flex items-center gap-1 text-2xs text-fg-tertiary">
                                      <MetricIcon kind="memory" size="xs" />
                                      {t("nodes.telemetry.memory")}
                                    </span>
                                    <span className="font-mono text-xs font-semibold tabular-nums text-fg">
                                      <MetricFlow value={memPct} decimals={1} suffix="%" />
                                    </span>
                                  </div>
                                  <HairlineMeter value={memPct} tone={memPct >= 90 ? "danger" : memPct >= 75 ? "warning" : "memory"} size="xs" label={t("nodes.telemetry.memory")} />
                                </div>
                                <div className="flex flex-col gap-0.5">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="inline-flex items-center gap-1 text-2xs text-fg-tertiary">
                                      <MetricIcon kind="disk" size="xs" />
                                      {t("nodes.telemetry.disk")}
                                    </span>
                                    <span className="font-mono text-2xs tabular-nums text-fg-secondary">
                                      {sample.disk_used_bytes !== undefined ? formatGiB(sample.disk_used_bytes, 1) : "—"} ({diskPct.toFixed(0)}%)
                                    </span>
                                  </div>
                                  <HairlineMeter value={diskPct} tone={diskPct >= 90 ? "danger" : diskPct >= 75 ? "warning" : "disk"} size="xs" label={t("nodes.telemetry.disk")} />
                                </div>
                                <div className="flex flex-col justify-between gap-0.5">
                                  <span className="inline-flex items-center gap-1 text-2xs text-fg-tertiary">
                                    <MetricIcon kind="network" size="xs" />
                                    {t("nodes.telemetry.net")}
                                  </span>
                                  <p className="flex flex-wrap items-center gap-x-2 font-mono text-2xs tabular-nums text-fg-secondary">
                                    <span className="inline-flex items-center gap-0.5">
                                      <MetricIcon kind="download" size="xs" />
                                      {sample.net_rx_bps !== undefined ? formatByteRate(sample.net_rx_bps) : "—"}
                                    </span>
                                    <span className="inline-flex items-center gap-0.5">
                                      <MetricIcon kind="upload" size="xs" />
                                      {sample.net_tx_bps !== undefined ? formatByteRate(sample.net_tx_bps) : "—"}
                                    </span>
                                  </p>
                                </div>
                              </div>
                            </SpotlightCard>
                          );
                        })}
                      </div>
                    </section>
                  ) : null}

                  {traffic.length > 0 ? (
                    <Card as="section" className={telemetry.length > 0 ? "wide:col-span-5" : "wide:col-span-12"}>
                      <CardHeader title={<span className="inline-flex items-center gap-2"><MetricIcon kind="traffic" tinted size="sm" />{t("nodes.telemetry.trafficTitle")}</span>} description={t("nodes.telemetry.trafficDesc")} />
                      <CardBody>
                        <TrafficBarChart
                          items={traffic}
                          nodeNames={new Map(fleet.map((n) => [n.id, n.name || n.id]))}
                          labels={{ rx: t("nodes.telemetry.rx"), tx: t("nodes.telemetry.tx") }}
                        />
                      </CardBody>
                    </Card>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </ResourceView>
      </div>
    </FleetScaffold>
  );
}
