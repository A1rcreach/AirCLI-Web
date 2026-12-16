import { RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Card, CardBody } from "../../components/base/Card";
import { Badge } from "../../components/base/Badge";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { AppLink, useNavigation } from "../../routing";
import { NodesScaffold } from "./NodesScaffold";
import { HubPanel } from "./HubPanel";
import { NodeStatusBadge, staleHint } from "./labels";
import { asNodeStatus } from "./model";
import { useNodesSource } from "./nodes-source-context";
import type { NodeRecord } from "./source";

/** /nodes：Hub 状态 + 节点名录。 */
export function NodesPage() {
  const { t, format } = useI18n();
  const source = useNodesSource();
  const now = useNow();
  const { navigate } = useNavigation();
  const hub = useResource((signal) => source.hubStatus(signal), [source]);
  const nodes = useResource((signal) => source.list(signal), [source]);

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
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3 compact:grid-cols-4">
                {stats.map((s) => (
                  <div key={s.key} className="rounded-lg border border-line-subtle bg-surface px-4 py-3">
                    <p className="text-xs text-fg-tertiary">{s.label}</p>
                    <p className={"type-metric mt-1 " + s.tone}>{s.value}</p>
                  </div>
                ))}
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="type-title text-fg">{t("nodes.fleet.title")}</h2>
                <span className="text-xs text-fg-tertiary">{t("nodes.fleet.count", { n: list.length })}</span>
              </div>
              {list.length === 0 ? (
                <Card className="border-dashed">
                  <CardBody className="flex flex-col items-start gap-3 py-8">
                    <p className="text-sm font-medium text-fg">{t("nodes.fleet.empty")}</p>
                    <p className="max-w-lg text-sm text-fg-secondary">{t("nodes.fleet.emptyHint")}</p>
                    <div className="flex flex-wrap gap-2">
                      <AppLink to="/nodes/tokens" className="text-sm text-accent-fg hover:underline">{t("nodes.tab.tokens")}</AppLink>
                      <span className="text-fg-tertiary">·</span>
                      <AppLink to="/nodes/enroll" className="text-sm text-accent-fg hover:underline">{t("nodes.tab.enroll")}</AppLink>
                    </div>
                  </CardBody>
                </Card>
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
