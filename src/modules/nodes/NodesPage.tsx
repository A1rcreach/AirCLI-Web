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
          {(list) => (
            <div className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="type-title text-fg">{t("nodes.fleet.title")}</h2>
                <span className="text-xs text-fg-tertiary">{t("nodes.fleet.count", { n: list.length })}</span>
              </div>
              {list.length === 0 ? (
                <Card>
                  <CardBody>
                    <p className="text-sm text-fg-secondary">{t("nodes.fleet.empty")}</p>
                    <p className="mt-2 text-xs text-fg-tertiary">{t("nodes.fleet.emptyHint")}</p>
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
          )}
        </ResourceView>
      </div>
    </NodesScaffold>
  );
}
