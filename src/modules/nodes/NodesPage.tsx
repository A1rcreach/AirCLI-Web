import { EmptyState } from "../../components/composite/EmptyState";
import { buttonClassName } from "../../components/base/button-styles";
import { StatBand } from "../../components/composite/StatBand";
import { RefreshCw, Network, Activity } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { AppLink, useNavigation } from "../../routing";
import { useAppClient, queryKeys, useTelemetryCluster } from "../../api";
import { AnimatedNumber, SpotlightCard } from "../../motion";
import { TrafficBarChart } from "../../components/charts";
import type { NodeTrafficMonthly } from "../../contract/contract";
import { NodesScaffold } from "./NodesScaffold";
import { HubPanel } from "./HubPanel";
import { NodeStatusBadge } from "./labels";
import { asNodeStatus, staleHint } from "./model";
import { useNodesSource } from "./nodes-source-context";
import type { NodeRecord } from "./source";

function fmtRate(bps: number): string {
  if (bps < 1024) return `${bps.toFixed(0)} B/s`;
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
}

function fmtGiB(bytes: number): string {
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GiB`;
}

/** /nodes：Hub 状态 + 节点名录。 */
export function NodesPage() {
  const { t, format } = useI18n();
  const source = useNodesSource();
  const client = useAppClient();
  const now = useNow();
  const { navigate } = useNavigation();
  const hub = useResource((signal) => source.hubStatus(signal), [source]);
  const nodes = useResource((signal) => source.list(signal), [source]);
  const telemetry = useTelemetryCluster(true);
  const { data: traffic = [] } = useQuery<NodeTrafficMonthly[]>({
    queryKey: queryKeys.nodeTelemetryTraffic(),
    queryFn: () => client.call("node.telemetry.traffic", {}),
    staleTime: 60_000,
  });

  const reload = () => {
    hub.reload();
    nodes.reload();
  };

  const columns: Column<NodeRecord>[] = [
    {
      key: "name",
      header: t("nodes.col.name"),
      cell: (n) => (
        <span className="flex flex-col gap-0.5">
          <AppLink to="/nodes/$id" params={{ id: n.id }} className="font-medium text-accent-fg hover:underline">
            {n.name || n.id}
          </AppLink>
          <span className="font-mono text-2xs text-fg-tertiary">{n.id}</span>
        </span>
      ),
    },
    {
      key: "status",
      header: t("nodes.col.status"),
      cell: (n) => (
        <span className="flex flex-wrap items-center gap-2">
          <NodeStatusBadge status={n.status} />
          {staleHint(n.status, n.inventoryStale) ? (
            <Badge tone="warning">{t("nodes.inventory.stale")}</Badge>
          ) : null}
        </span>
      ),
    },
    {
      key: "seen",
      header: t("nodes.col.lastSeen"),
      cell: (n) => (n.lastSeen ? format.prefs.relative ? format.relative(n.lastSeen, now) : format.dateTime(n.lastSeen) : "—"),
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
      cell: (n) =>
        n.capabilities.length ? (
          <span className="flex flex-wrap gap-1">
            {n.capabilities.map((c) => (
              <Badge key={c} tone="neutral">{c}</Badge>
            ))}
          </span>
        ) : (
          <span className="text-fg-tertiary">—</span>
        ),
    },
  ];

  return (
    <NodesScaffold
      section="fleet"
      actions={
        <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={reload}>
          {t("common.refresh")}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <ResourceView resource={hub}>{(s) => <HubPanel status={s} onChanged={hub.reload} />}</ResourceView>
        <ResourceView resource={nodes}>
          {(list) => {
            const count = (pred: (n: NodeRecord) => boolean) => list.filter(pred).length;
            const stats = [
              { key: "total", label: t("nodes.fleet.stat.total"), value: list.length, tone: "text-fg" },
              { key: "online", label: t("nodes.fleet.stat.online"), value: count((n) => asNodeStatus(n.status) === "online"), tone: "text-state-success" },
              { key: "offline", label: t("nodes.fleet.stat.offline"), value: count((n) => asNodeStatus(n.status) === "offline"), tone: "text-state-warning" },
              { key: "other", label: t("nodes.fleet.stat.other"), value: count((n) => { const s = asNodeStatus(n.status); return s === "joining" || s === "revoked"; }), tone: "text-state-info" },
            ];
            return (
            <div className="flex flex-col gap-5">
              <StatBand label={t("nodes.fleet.title")} stats={stats} />
              {telemetry.length > 0 ? (
                <section className="flex flex-col gap-3">
                  <div className="flex items-center gap-2">
                    <Activity aria-hidden className="size-4 text-accent-fg" />
                    <h2 className="type-title text-fg">{t("nodes.telemetry.liveTitle")}</h2>
                  </div>
                  <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2 wide:grid-cols-3">
                    {telemetry.map((sample) => {
                      const memPct = sample.mem_total_bytes > 0 ? (sample.mem_used_bytes / sample.mem_total_bytes) * 100 : 0;
                      const diskPct = sample.disk_total_bytes > 0 ? (sample.disk_used_bytes / sample.disk_total_bytes) * 100 : 0;
                      const nodeInfo = list.find((n) => n.id === sample.node_id);
                      return (
                        <SpotlightCard
                          key={sample.node_id}
                          glow="accent"
                          className="cursor-pointer p-4"
                          onClick={() => void navigate({ to: "/nodes/$id", params: { id: sample.node_id } })}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-fg">{nodeInfo?.name || sample.node_id}</p>
                              <p className="font-mono text-2xs text-fg-tertiary">{sample.node_id}</p>
                            </div>
                            <Badge tone={sample.cpu_percent >= 90 || memPct >= 90 ? "warning" : "success"}>
                              {t("nodes.telemetry.load", { load: sample.load1.toFixed(2) })}
                            </Badge>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <span className="text-fg-tertiary">CPU</span>
                              <p className="font-mono text-base font-semibold text-fg">
                                <AnimatedNumber value={sample.cpu_percent} decimals={1} />%
                              </p>
                            </div>
                            <div>
                              <span className="text-fg-tertiary">{t("nodes.telemetry.memory")}</span>
                              <p className="font-mono text-base font-semibold text-fg">
                                <AnimatedNumber value={memPct} decimals={1} />%
                              </p>
                            </div>
                            <div>
                              <span className="text-fg-tertiary">{t("nodes.telemetry.disk")}</span>
                              <p className="font-mono text-xs text-fg-secondary">
                                {fmtGiB(sample.disk_used_bytes)} ({diskPct.toFixed(0)}%)
                              </p>
                            </div>
                            <div>
                              <span className="text-fg-tertiary">{t("nodes.telemetry.net")}</span>
                              <p className="font-mono text-2xs text-fg-secondary">
                                ↓ {fmtRate(sample.net_rx_bps)} / ↑ {fmtRate(sample.net_tx_bps)}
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
                <Card as="section">
                  <CardHeader title={t("nodes.telemetry.trafficTitle")} description={t("nodes.telemetry.trafficDesc")} />
                  <CardBody>
                    <TrafficBarChart
                      items={traffic}
                      labels={{ rx: t("nodes.telemetry.rx"), tx: t("nodes.telemetry.tx") }}
                    />
                  </CardBody>
                </Card>
              ) : null}
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="type-title text-fg">{t("nodes.fleet.title")}</h2>
                <span className="text-xs text-fg-tertiary">{t("nodes.fleet.count", { n: list.length })}</span>
              </div>
              {list.length === 0 ? (
                <EmptyState
                  icon={<Network className="size-5" />}
                  title={t("nodes.fleet.empty")}
                  description={t("nodes.fleet.emptyHint")}
                  actions={
                    <>
                      <AppLink to="/nodes/tokens" className={buttonClassName("secondary", "md")}>{t("nodes.tab.tokens")}</AppLink>
                      <AppLink to="/nodes/enroll" className={buttonClassName("primary", "md")}>{t("nodes.tab.enroll")}</AppLink>
                    </>
                  }
                />
              ) : (
                <DataTable
                  label={t("nodes.fleet.title")}
                  columns={columns}
                  rows={[...list].sort((a, b) => {
                    const rank = (s: string) => (asNodeStatus(s) === "online" ? 0 : asNodeStatus(s) === "joining" ? 1 : asNodeStatus(s) === "offline" ? 2 : 3);
                    return rank(a.status) - rank(b.status) || a.name.localeCompare(b.name);
                  })}
                  rowKey={(n) => n.id}
                  onSelect={(n) => void navigate({ to: "/nodes/$id", params: { id: n.id } })}
                  empty={t("nodes.fleet.empty")}
                />
              )}
            </div>
            );
          }}
        </ResourceView>
      </div>
    </NodesScaffold>
  );
}
